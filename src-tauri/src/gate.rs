use super::*;
use chrono::{Duration, NaiveDateTime, NaiveTime};
use std::collections::HashMap;

pub fn config(r: &[V]) -> V {
    let mut c = json!({"start":true,"background":true,"device":"","mode":"Automático","delay":30,"ask_minutes":120,"retry":true,"sounds":true,"volume":70,"alerts":true,"photo":true,"days":true,"warn":3,"cleanup":true,"allDay":false,"close":"22:00","grace":30,"hours":6,"confirm":true});
    if let Some(saved) = rows(r, "settings")
        .next()
        .and_then(|g| g["gate"].as_object())
    {
        for (k, v) in saved {
            c[k] = v.clone();
        }
    }
    c
}

pub fn validate(c: &V) -> Result<V> {
    let mut out = config(&[]);
    for (k, field) in out.as_object_mut().unwrap() {
        if field.is_boolean() && !c[k].is_boolean() {
            return Err("Revisa las opciones del lector".into());
        }
        *field = c[k].clone();
    }
    for (k, min, max) in [
        ("delay", 1, 600),
        ("ask_minutes", 1, 2880),
        ("volume", 0, 100),
        ("warn", 0, 365),
        ("grace", 0, 360),
        ("hours", 1, 48),
    ] {
        num(c, k, min, max)?;
    }
    NaiveTime::parse_from_str(need(c, "close")?, "%H:%M").map_err(|_| "Hora de cierre inválida")?;
    if !matches!(
        s(c, "mode"),
        "Automático" | "Solo entradas" | "Solo salidas"
    ) || !c["device"].is_string()
        || s(c, "device").len() > 512
    {
        return Err("Configuración de lector inválida".into());
    }
    Ok(out)
}

// Events are ordered by insertion, including corrections and delayed closures.
pub fn latest(r: &[V]) -> HashMap<i64, &V> {
    let mut last = HashMap::new();
    for a in rows(r, "access").filter(|a| matches!(s(a, "status"), "Entrada" | "Salida")) {
        last.entry(n(a, "member")).or_insert(a);
    }
    last
}
fn stamp(a: &V) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s(a, "at"), "%Y-%m-%d %H:%M:%S").ok()
}
fn deadline(start: NaiveDateTime, c: &V) -> NaiveDateTime {
    let max = start + Duration::hours(n(c, "hours"));
    if c["allDay"] == true {
        return max;
    }
    let Ok(time) = NaiveTime::parse_from_str(s(c, "close"), "%H:%M") else {
        return max;
    };
    let mut close = start.date().and_time(time) + Duration::minutes(n(c, "grace"));
    if close - Duration::days(1) > start {
        close -= Duration::days(1)
    }
    if close <= start {
        close += Duration::days(1)
    }
    close.min(max)
}

pub async fn sweep(
    db: &mut SqliteConnection,
    r: &mut Vec<V>,
    now: NaiveDateTime,
    c: &V,
) -> Result<()> {
    if c["cleanup"] != true {
        return Ok(());
    }
    let mut pending = vec![];
    for (mid, a) in latest(r) {
        if a["status"] != "Entrada" {
            continue;
        }
        let Some(start) = stamp(a) else { continue };
        let end = deadline(start, c);
        if end > now {
            continue;
        }
        let mut event = json!({"at":end.format("%Y-%m-%d %H:%M:%S").to_string(),"member":mid,"name":a["name"],"status":"Salida","source":"Automática","entry":a["id"],"reason":"Cierre automático de visita pendiente"});
        let id = sqlx::query("INSERT INTO records(kind,data) VALUES('access',?)")
            .bind(event.to_string())
            .execute(&mut *db)
            .await
            .map_err(err)?
            .last_insert_rowid();
        event["id"] = id.into();
        event["kind"] = "access".into();
        let mut log = json!({"name":format!("Cierre automático · {}",s(a,"name")),"actor":"PowerGym","op":"auto_close","member":mid,"target":id,"at":now.format("%Y-%m-%d %H:%M:%S").to_string()});
        let audit = sqlx::query("INSERT INTO records(kind,data) VALUES('audit',?)")
            .bind(log.to_string())
            .execute(&mut *db)
            .await
            .map_err(err)?
            .last_insert_rowid();
        log["id"] = audit.into();
        log["kind"] = "audit".into();
        pending.extend([event, log]);
    }
    pending.reverse();
    r.splice(0..0, pending);
    Ok(())
}

const EXPIRED: &str = "La confirmación ya no es válida. Vuelve a presentar el carné.";
pub struct Pending {
    ticket: String,
    pub issued: std::time::Instant,
    uid: i64,
    entry: i64,
    scan: V,
}

pub fn handle(
    r: &[V],
    v: &V,
    now: NaiveDateTime,
    c: &V,
    me: &V,
    pending: &mut Option<Pending>,
    changes: &mut Vec<(&str, V)>,
) -> Result<V> {
    let uid = n(me, "id");
    let desk = me["role"] != "Quiosco";
    if v.get("ticket").is_some() || v.get("choice").is_some() {
        let ticket = need(v, "ticket")?;
        let action = need(v, "choice")?;
        if !matches!(action, "Entrada" | "Salida" | "Cancelar")
            || !pending
                .as_ref()
                .is_some_and(|p| p.uid == uid && p.ticket == ticket)
        {
            return Err(EXPIRED.into());
        }
        let p = pending.take().unwrap();
        if action == "Cancelar" {
            return Ok(json!({"status":"Ignorado"}));
        }
        if p.issued.elapsed().as_secs() >= 10 {
            return Err(EXPIRED.into());
        }
        return evaluate(r, &p.scan, now, c, desk, changes, Some((p.entry, action)));
    }
    let mut event = record(r, v, now, c, desk, changes)?;
    if event["status"] == "Confirmar" {
        let ticket = security::token();
        *pending = Some(Pending {
            ticket: ticket.clone(),
            issued: std::time::Instant::now(),
            uid,
            entry: n(&event, "entry"),
            scan: v.clone(),
        });
        event.as_object_mut().unwrap().remove("entry");
        event["ticket"] = ticket.into();
    }
    Ok(event)
}

pub fn record(
    r: &[V],
    v: &V,
    now: NaiveDateTime,
    c: &V,
    desk: bool,
    changes: &mut Vec<(&str, V)>,
) -> Result<V> {
    evaluate(r, v, now, c, desk, changes, None)
}

fn evaluate(
    r: &[V],
    v: &V,
    now: NaiveDateTime,
    c: &V,
    desk: bool,
    changes: &mut Vec<(&str, V)>,
    choice: Option<(i64, &str)>,
) -> Result<V> {
    let doc = need(v, "doc")?;
    let correction = !v["direction"].is_null();
    let source = if correction {
        if !desk {
            return Err("Operación no permitida".into());
        }
        if !matches!(s(v, "direction"), "Entrada" | "Salida")
            || need(v, "reason")?.chars().count() < 4
            || (c["confirm"] == true && v["confirmed"] != true)
        {
            return Err("Confirma el movimiento y explica el motivo".into());
        }
        "Corrección"
    } else if v["camera"] == true {
        "Cámara"
    } else {
        "Lector o documento"
    };
    let person = rows(r, "member").find(|m| {
        if v["camera"] == true
            || (doc.starts_with("PG")
                && doc.len() == 34
                && doc[2..].bytes().all(|x| x.is_ascii_hexdigit()))
        {
            s(m, "qr") == doc
        } else {
            s(m, "doc") == doc || s(m, "code") == doc || s(m, "qr") == doc
        }
    });
    let Some(m) = person else {
        if choice.is_some() {
            return Err(EXPIRED.into());
        }
        return Ok(
            json!({"member":0,"name":"Sin identificar","status":"Denegado","reason":"Documento o código no reconocido","source":source}),
        );
    };
    let mid = n(m, "id");
    let last = latest(r);
    let prev = last.get(&mid).copied();
    let inside = prev.is_some_and(|a| a["status"] == "Entrada");
    let mut event = json!({"member":mid,"name":m["name"],"status":"Denegado","source":source});
    if correction {
        event["note"] = need(v, "reason")?.into();
    }
    if !correction
        && prev.is_some_and(|a| {
            a["source"] != "Automática"
                && stamp(a).is_some_and(|ts| (0..n(c, "delay")).contains(&(now - ts).num_seconds()))
        })
    {
        event["status"] = "Ignorado".into();
        event["reason"] = "Movimiento ya registrado".into();
        return Ok(event);
    }
    let mut reentry = false;
    if !correction && c["mode"] == "Automático" && inside {
        let entry = prev.unwrap();
        if let Some(start) = stamp(entry) {
            let minutes = (now - start).num_minutes();
            if minutes >= n(c, "ask_minutes") {
                if let Some((expected, answer)) = choice {
                    if n(entry, "id") != expected {
                        return Err(EXPIRED.into());
                    }
                    reentry = answer == "Entrada";
                    event["source"] = "Confirmación".into();
                    if reentry {
                        changes.push(("access",json!({"member":mid,"name":m["name"],"entry":entry["id"],"status":"Salida","source":"Salida olvidada","reason":"Cierre por reingreso confirmado"})));
                    }
                } else {
                    return Ok(
                        json!({"member":mid,"name":m["name"],"status":"Confirmar","entry":entry["id"],"since":s(entry,"at"),"minutes":minutes}),
                    );
                }
            }
        }
    }
    if choice.is_some() && event["source"] != "Confirmación" {
        return Err(EXPIRED.into());
    }
    let exit = if reentry {
        false
    } else if correction {
        v["direction"] == "Salida"
    } else {
        match s(c, "mode") {
            "Solo entradas" => false,
            "Solo salidas" => true,
            _ => inside,
        }
    };
    let t = now.date().to_string();
    if exit && inside {
        let entry = prev.unwrap();
        event["status"] = "Salida".into();
        event["entry"] = entry["id"].clone();
        event["reason"] = "Salida registrada".into();
        if let Some(start) = stamp(entry) {
            event["minutes"] = (now - start).num_minutes().max(0).into();
        }
    } else if exit {
        event["reason"] = "Sin entrada previa".into();
    } else if inside && !reentry {
        event["reason"] = "El miembro ya está dentro".into();
    } else if let Some(a) = rows(r, "sub").find(|a| subscription_belongs(a, mid) && valid(a, &t)) {
        let count =
            last.values().filter(|a| a["status"] == "Entrada").count() - usize::from(reentry);
        if count >= n(rows(r, "settings").next().unwrap(), "capacity") as usize {
            event["reason"] = "Aforo completo".into();
        } else {
            let days = (day(s(a, "end"))? - now.date()).num_days();
            event["status"] = "Entrada".into();
            event["reason"] = format!("{} · Hasta {}", s(a, "name"), s(a, "end")).into();
            event["plan"] = a["name"].clone();
            event["remaining"] = days.into();
            event["warning"] = (days <= n(c, "warn")).into();
            let mut a = a.clone();
            a["used"] = (n(&a, "used") + 1).into();
            changes.push(("sub", a));
        }
    } else {
        let contracts =
            || rows(r, "sub").filter(|a| subscription_belongs(a, mid) && s(a, "cancel").is_empty());
        event["reason"] = if contracts().any(|a| !s(a, "freeze").is_empty()) {
            "Membresía congelada"
        } else if contracts().any(|a| {
            s(a, "start") <= t.as_str()
                && s(a, "end") >= t.as_str()
                && n(a, "limit") > 0
                && n(a, "used") >= n(a, "limit")
        }) {
            "Sin visitas disponibles"
        } else if contracts().any(|a| s(a, "end") < t.as_str()) {
            "Membresía vencida"
        } else {
            "Sin membresía vigente"
        }
        .into();
    }
    Ok(event)
}
