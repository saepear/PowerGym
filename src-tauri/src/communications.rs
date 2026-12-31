use super::*;
use chrono::NaiveTime;
use std::collections::HashMap;

pub fn rules(r: &[V]) -> Vec<V> {
    [
 ("welcome","Bienvenida","Hola {nombre}, te damos la bienvenida a PowerGym. ¡Te esperamos!",0),
 ("renew","Próxima renovación","Hola {nombre}, tu plan {plan} vence el {fecha}. Puedes renovarlo en recepción.",3),
 ("expiry","Vencimiento","Hola {nombre}, hoy termina tu plan {plan}. ¿Quieres renovarlo?",0),
 ("return","Recuperación","Hola {nombre}, extrañamos verte en PowerGym. Tu plan terminó el {fecha}. ¿Quieres volver?",7),
 ("inactive","Inactividad","Hola {nombre}, llevas {dias} días sin entrenar en PowerGym. ¡Te esperamos!",14),
 ("balance","Saldo pendiente","Hola {nombre}, tienes un saldo pendiente de $ {saldo} en tu plan {plan}. Consulta en recepción.",0),
 ("birthday","Cumpleaños","¡Feliz cumpleaños, {nombre}! Te deseamos un gran día en PowerGym.",0),
 ("booking","Reserva confirmada","Hola {nombre}, tu reserva para {clase} está confirmada para el {fecha}.",0),
 ("cancel","Clase cancelada","Hola {nombre}, se canceló la clase {clase} del {fecha}. Contacta con recepción para reprogramar.",0)
 ].into_iter().map(|(code,name,body,days)|rows(r,"comm_rule").find(|x|x["code"]==code).cloned().unwrap_or_else(||json!({"name":name,"code":code,"body":body,"days":days,"start":"08:00","stop":"20:00","mode":"Revisión","template":"","language":"es_CO"}))).collect()
}
fn credentials() -> Option<(String, String)> {
    let id = std::env::var("POWERGYM_WA_PHONE_ID").ok()?;
    let token = std::env::var("POWERGYM_WA_TOKEN").ok()?;
    (!id.is_empty() && id.bytes().all(|c| c.is_ascii_digit()) && !token.trim().is_empty())
        .then_some((id, token))
}
pub fn info(r: &[V], native: bool) -> V {
    json!({"rules":rules(r),"connected":native&&credentials().is_some()})
}
fn phone(m: &V) -> String {
    let mut p: String = s(m, "phone").chars().filter(char::is_ascii_digit).collect();
    if p.len() == 10 && p.starts_with('3') {
        p.insert_str(0, "57")
    }
    p
}
fn variables(code: &str) -> Vec<&'static str> {
    let mut keys = vec!["nombre"];
    match code {
        "renew" | "expiry" | "return" => keys.extend(["plan", "fecha"]),
        "inactive" => keys.push("dias"),
        "balance" => keys.extend(["saldo", "plan"]),
        "booking" | "cancel" => keys.extend(["clase", "fecha"]),
        _ => (),
    }
    keys
}
pub fn edit(
    r: &[V],
    op: &str,
    v: &V,
    at: &str,
    actor: &str,
    native: bool,
) -> Result<(&'static str, V, String)> {
    let mid = n(v, "member");
    match op {
        "contact" => {
            let m = find(r, "member", mid)?;
            let p = phone(m);
            let consent = v["consent"] == true;
            if consent && (!(8..=15).contains(&p.len()) || p.starts_with('0')) {
                return Err("Revisa el teléfono del miembro".into());
            }
            let birth = s(v, "birth");
            if !birth.is_empty() && day(birth)? > Local::now().date_naive() {
                return Err("Fecha de nacimiento futura".into());
            }
            let old = rows(r, "contact").find(|x| n(x, "member") == mid);
            let entry = json!({"id":old.map_or(0,|x|n(x,"id")),"member":mid,"phone":p,"birth":birth,"consent":consent,"offers":consent&&v["offers"]==true,"at":at,"actor":actor});
            Ok((
                "contact",
                entry,
                format!(
                    "Preferencias de WhatsApp · {} · {}",
                    s(m, "name"),
                    if consent {
                        "Autorizado"
                    } else {
                        "Sin autorización"
                    }
                ),
            ))
        }
        "comm_rule" => {
            let code = need(v, "code")?;
            let mut a = rules(r)
                .into_iter()
                .find(|x| x["code"] == code)
                .ok_or("Regla inválida")?;
            let mode = need(v, "mode")?;
            if !matches!(mode, "Pausada" | "Revisión" | "Automática") {
                return Err("Modo inválido".into());
            }
            for k in ["start", "stop"] {
                NaiveTime::parse_from_str(need(v, k)?, "%H:%M").map_err(|_| "Horario inválido")?;
            }
            if s(v, "start") >= s(v, "stop") {
                return Err("El fin debe ser posterior al inicio".into());
            }
            let body = need(v, "body")?;
            let mut check = body.to_owned();
            for key in variables(code) {
                check = check.replace(&format!("{{{key}}}"), "")
            }
            if body.chars().count() > 900 || check.contains(['{', '}']) {
                return Err("Revisa las variables o la longitud del mensaje".into());
            }
            if mode == "Automática" {
                if !native || credentials().is_none() {
                    return Err("Faltan las credenciales de WhatsApp Business".into());
                }
                if !need(v, "template")?
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
                    || !need(v, "language")?
                        .bytes()
                        .all(|b| b.is_ascii_alphabetic() || b == b'_')
                {
                    return Err("Revisa la plantilla aprobada y su idioma".into());
                }
            }
            if n(&a, "days") > 0 {
                a["days"] = num(v, "days", 1, 365)?.into()
            }
            for k in ["body", "mode", "template", "language", "start", "stop"] {
                a[k] = s(v, k).into()
            }
            let label = format!("Automatización · {} · {mode}", s(&a, "name"));
            Ok(("comm_rule", a, label))
        }
        _ => {
            let mut a = find(r, "message", n(v, "id"))?.clone();
            let status = need(v, "status")?;
            if !matches!(
                (s(&a, "status"), status),
                ("Pendiente", "Omitido" | "Preparado")
                    | ("Preparado", "Enviado manualmente" | "Omitido")
                    | (
                        "Error" | "Por verificar" | "En proceso",
                        "Omitido" | "Pendiente"
                    )
            ) {
                return Err("El mensaje cambió. Actualiza la bandeja".into());
            }
            if a["status"] == "En proceso"
                && s(&a, "updated")
                    > (Local::now() - chrono::Duration::minutes(5))
                        .format("%Y-%m-%d %H:%M:%S")
                        .to_string()
                        .as_str()
            {
                return Err("Espera a que termine la solicitud".into());
            }
            if status == "Preparado" {
                let m = find(r, "member", n(&a, "member"))?;
                if phone(m) != s(&a, "phone")
                    || !rows(r, "contact").any(|p| {
                        p["member"] == a["member"]
                            && p["consent"] == true
                            && p["phone"] == a["phone"]
                    })
                {
                    return Err("Revisa el consentimiento".into());
                }
            }
            a["status"] = status.into();
            a["updated"] = at.into();
            a["actor"] = actor.into();
            Ok((
                "message",
                a,
                format!("WhatsApp · {status} · #{}", n(v, "id")),
            ))
        }
    }
}

fn render(body: &str, vars: &V) -> (String, Vec<V>) {
    let mut out = String::new();
    let mut args = vec![];
    let mut pieces = body.split('{');
    out.push_str(pieces.next().unwrap_or(""));
    for part in pieces {
        if let Some((key, tail)) = part.split_once('}') {
            let val = s(vars, key);
            out.push_str(val);
            out.push_str(tail);
            args.push(json!({"type":"text","text":val}));
        }
    }
    (out, args)
}

fn candidates(r: &[V], now: &str) -> Vec<V> {
    let mut output = vec![];
    let today = &now[..10];
    let date = day(today).unwrap();
    let rules = rules(r);
    let contacts: HashMap<_, _> = rows(r, "contact")
        .filter(|p| p["consent"] == true)
        .map(|p| (n(p, "member"), p))
        .collect();
    if contacts.is_empty() {
        return output;
    }
    let mut visits = HashMap::new();
    for a in rows(r, "access").filter(|a| a["status"] == "Entrada") {
        visits.entry(n(a, "member")).or_insert(s(a, "at"));
    }
    let mut contracts: HashMap<i64, Vec<&V>> = HashMap::new();
    let mut active = std::collections::HashSet::new();
    for sub in rows(r, "sub").filter(|x| s(x, "cancel").is_empty() && s(x, "freeze").is_empty()) {
        contracts.entry(n(sub, "member")).or_default().push(sub);
        if valid(sub, today) {
            active.insert(n(sub, "member"));
            active.extend(
                sub["members"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(V::as_i64),
            );
        }
    }
    let mut bookings: HashMap<i64, Vec<&V>> = HashMap::new();
    for b in rows(r, "reserve").filter(|b| s(b, "date").replace('T', " ").as_str() > &now[..16]) {
        bookings.entry(n(b, "member")).or_default().push(b);
    }
    for m in rows(r, "member") {
        let mid = n(m, "id");
        let Some(p) = contacts.get(&mid) else {
            continue;
        };
        let dest = phone(m);
        if p["phone"] != dest {
            continue;
        }
        let subs = contracts.remove(&mid).unwrap_or_default();
        let latest = subs.iter().max_by_key(|x| s(x, "end"));
        for a in &rules {
            let code = s(a, "code");
            if a["mode"] == "Pausada"
                || (matches!(code, "inactive" | "return" | "birthday") && p["offers"] != true)
            {
                continue;
            }
            let mut emit = |key: String, vars: V| {
                let mut vars = vars;
                vars["nombre"] = m["name"].clone();
                let (body, params) = render(s(a, "body"), &vars);
                output.push(json!({"key":format!("{mid}:{code}:{key}"),"member":mid,"name":m["name"],"phone":dest,"code":code,"subject":a["name"],"body":body,"params":params,"mode":a["mode"],"language":a["language"],"template":a["template"],"start":a["start"],"stop":a["stop"],"status":"Pendiente","at":now,"updated":now}));
            };
            match code {
                "welcome" if s(m, "at").starts_with(today) => emit("alta".into(), json!({})),
                "birthday" if s(p, "birth").get(5..) == Some(&today[5..]) => {
                    emit(today.into(), json!({}))
                }
                "inactive" if active.contains(&mid) => {
                    let last = visits.get(&mid).copied().unwrap_or(s(m, "at"));
                    if let Some(start) = last.get(..10).and_then(|d| day(d).ok()) {
                        let days = (date - start).num_days();
                        if days >= n(a, "days") {
                            emit(last.into(), json!({"dias":days.to_string()}))
                        }
                    }
                }
                "balance" => {
                    for sub in &subs {
                        let due = n(sub, "price") - n(sub, "paid");
                        if due > 0 {
                            emit(
                                format!("{}-{due}", n(sub, "id")),
                                json!({"plan":sub["name"],"saldo":due.to_string()}),
                            )
                        }
                    }
                }
                "renew" | "expiry" | "return" => {
                    if let Some(sub) = latest {
                        if let Ok(end) = day(s(sub, "end")) {
                            let days = (end - date).num_days();
                            if (code == "renew" && days > 0 && days <= n(a, "days"))
                                || (code == "expiry" && days == 0)
                                || (code == "return" && days == -n(a, "days"))
                            {
                                emit(
                                    format!("{}-{end}", n(sub, "id")),
                                    json!({"plan":sub["name"],"fecha":end.format("%d/%m/%Y").to_string()}),
                                )
                            }
                        }
                    }
                }
                "booking" | "cancel" => {
                    for b in bookings.get(&mid).into_iter().flatten() {
                        if (code == "cancel" && b["class_cancel"] == true)
                            || (code == "booking" && b["cancelled"] != true && b["waiting"] != true)
                        {
                            emit(
                                n(b, "id").to_string(),
                                json!({"clase":b["name"],"fecha":s(b,"date").replace('T'," ")}),
                            )
                        }
                    }
                }
                _ => (),
            }
        }
    }
    output
}

async fn save(db: &mut SqliteConnection, item: &V) -> Result<()> {
    sqlx::query("UPDATE records SET data=? WHERE kind='message' AND id=?")
        .bind(item.to_string())
        .bind(n(item, "id"))
        .execute(db)
        .await
        .map_err(err)?;
    Ok(())
}

pub async fn sync(db: &mut SqliteConnection, r: &mut Vec<V>, at: &str) -> Result<()> {
    let paused: std::collections::HashSet<_> = rules(r)
        .into_iter()
        .filter(|x| x["mode"] == "Pausada")
        .map(|x| s(&x, "code").to_string())
        .collect();
    let mut due: HashMap<String, V> = candidates(r, at)
        .into_iter()
        .map(|x| (s(&x, "key").to_owned(), x))
        .collect();
    for old in r.iter_mut().filter(|x| x["kind"] == "message") {
        let new = due.remove(s(old, "key"));
        if !matches!(
            s(old, "status"),
            "Pendiente" | "Preparado" | "Error" | "Pausado"
        ) {
            continue;
        }
        if let Some(mut fresh) = new {
            fresh["id"] = old["id"].clone();
            fresh["kind"] = "message".into();
            fresh["at"] = old["at"].clone();
            if [
                "phone", "name", "body", "mode", "start", "stop", "template", "language",
            ]
            .iter()
            .any(|k| old[*k] != fresh[*k])
            {
                if old["status"] == "Pendiente" || old["status"] == "Pausado" {
                    *old = fresh
                } else {
                    old["status"] = "Anulado".into()
                }
            } else {
                continue;
            }
        } else if (old["status"] == "Pendiente" || old["status"] == "Pausado")
            && paused.contains(s(old, "code"))
        {
            if old["status"] == "Pausado" {
                continue;
            }
            old["status"] = "Pausado".into();
            old["mode"] = "Pausada".into();
        } else {
            old["status"] = "Anulado".into()
        }
        old["updated"] = at.into();
        save(db, old).await?;
    }
    for mut x in due.into_values() {
        let id = sqlx::query("INSERT INTO records(kind,data) VALUES('message',?)")
            .bind(x.to_string())
            .execute(&mut *db)
            .await
            .map_err(err)?
            .last_insert_rowid();
        x["kind"] = "message".into();
        x["id"] = id.into();
        r.insert(0, x);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lifecycle_and_permissions() {
        let mut r = vec![
            json!({"id":1,"kind":"member","name":"Ana","phone":"3000000000","at":"2026-01-01 09:00:00"}),
            json!({"kind":"contact","member":1,"birth":"2000-01-15","phone":"573000000000","consent":true,"offers":true}),
            json!({"kind":"sub","id":3,"member":1,"name":"Mensual","start":"2026-01-01","end":"2026-01-18","price":50,"paid":30}),
            json!({"kind":"reserve","member":1,"id":4,"name":"Yoga","date":"2026-01-25T10:00"}),
        ];
        let has =
            |r: &[V], when: &str, code: &str| candidates(r, when).iter().any(|x| x["code"] == code);
        assert!(has(&r, "2026-01-01 10:00:00", "welcome"));
        let now = "2026-01-15 10:00:00";
        for key in ["renew", "inactive", "birthday", "balance", "booking"] {
            assert!(has(&r, now, key), "{key}");
        }
        assert!(has(&r, "2026-01-18 10:00:00", "expiry"));
        assert!(has(&r, "2026-01-25 10:00:00", "return"));
        let a = candidates(&r, now)
            .into_iter()
            .find(|x| x["code"] == "balance")
            .unwrap();
        let data = payload(&a);
        assert_eq!(data["to"], "573000000000");
        assert_eq!(
            data["template"]["components"][0]["parameters"][1]["text"],
            "20"
        );
        r[3]["class_cancel"] = true.into();
        r[3]["cancelled"] = true.into();
        assert!(has(&r, now, "cancel"));
        assert!(!has(&r, now, "booking"));
        r[1]["offers"] = false.into();
        assert!(!has(&r, now, "birthday"));
        assert!(!has(&r, now, "inactive"));
        r[2]["paid"] = 50.into();
        assert!(!has(&r, now, "balance"));
        r[0]["phone"] = "3100000000".into();
        assert!(candidates(&r, now).is_empty());
    }
    #[tokio::test]
    async fn outbox_and_revocation() {
        let mut g = Gym::open(None).await.unwrap();
        g.run(
            "setup",
            json!({"name":"A","password":"credentials","capacity":20}),
        )
        .await
        .unwrap();
        let id = g
            .run("member", json!({"name":"M","phone":"3000000000","doc":"1"}))
            .await
            .unwrap()["target"]
            .clone();
        let result = g
            .run("contact", json!({"member":id,"consent":true}))
            .await
            .unwrap();
        assert_eq!(result["data"]["message"][0]["status"], "Pendiente");
        let mid = result["data"]["message"][0]["id"].clone();
        let rule = result["comm"]["rules"][0].clone();
        let mut invalid = rule.clone();
        invalid["body"] = "Hola {password}".into();
        assert!(g.run("comm_rule", invalid).await.is_err());
        let mut paused = rule.clone();
        paused["mode"] = "Pausada".into();
        assert_eq!(
            g.run("comm_rule", paused).await.unwrap()["data"]["message"][0]["status"],
            "Pausado"
        );
        assert_eq!(
            g.run("comm_rule", rule).await.unwrap()["data"]["message"][0]["status"],
            "Pendiente"
        );
        assert_eq!(
            g.run("read", json!({})).await.unwrap()["data"]["message"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert!(claim(&mut g.db).await.unwrap().is_none());
        let state = g
            .run("contact", json!({"member":id,"consent":false}))
            .await
            .unwrap();
        assert_eq!(state["data"]["message"][0]["status"], "Anulado");
        assert!(g
            .run("message", json!({"id":mid,"status":"Preparado"}))
            .await
            .is_err());
        g.run(
            "user",
            json!({"name":"Coach","role":"Quiosco","password":"credentials"}),
        )
        .await
        .unwrap();
        let state = g
            .run("login", json!({"name":"Coach","password":"credentials"}))
            .await
            .unwrap();
        assert!(state["data"]["message"].is_null() && state["data"]["contact"].is_null());
        assert!(g
            .run("contact", json!({"member":id,"consent":true}))
            .await
            .is_err());
    }
    #[tokio::test]
    async fn one_claim_per_dispatch() {
        let mut g = Gym::open(None).await.unwrap();
        let mut a =
            json!({"status":"Pendiente","mode":"Automática","start":"00:00","stop":"00:00"});
        sqlx::query("INSERT INTO records(kind,data) VALUES('message',?)")
            .bind(a.to_string())
            .execute(&mut g.db)
            .await
            .unwrap();
        assert!(claim(&mut g.db).await.unwrap().is_none());
        a["stop"] = "24:00".into();
        sqlx::query("UPDATE records SET data=? WHERE kind='message'")
            .bind(a.to_string())
            .execute(&mut g.db)
            .await
            .unwrap();
        assert_eq!(
            claim(&mut g.db).await.unwrap().unwrap()["status"],
            "En proceso"
        );
        assert!(claim(&mut g.db).await.unwrap().is_none());
    }
}
fn payload(a: &V) -> V {
    let mut template = json!({"name":a["template"],"language":{"code":a["language"]}});
    if a["params"].as_array().is_some_and(|p| !p.is_empty()) {
        template["components"] = json!([{"type":"body","parameters":a["params"]}]);
    }
    json!({"messaging_product":"whatsapp","to":a["phone"],"type":"template","template":template})
}
async fn send(a: &V) -> (&'static str, String) {
    let Some((phone, token)) = credentials() else {
        return ("Error", "Sin credenciales".into());
    };
    let Ok(client) = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(12))
        .build()
    else {
        return ("Error", "Cliente no disponible".into());
    };
    let response = client
        .post(format!("https://graph.facebook.com/v25.0/{phone}/messages"))
        .bearer_auth(token)
        .json(&payload(a))
        .send()
        .await;
    if let Ok(res) = response {
        let status = res.status();
        if status.is_client_error() {
            return ("Error", format!("Meta · HTTP {}", status.as_u16()));
        }
        if status.is_success() {
            if let Ok(body) = res.json::<V>().await {
                if let Some(id) = body["messages"][0]["id"].as_str() {
                    return ("Aceptado por Meta", id.into());
                }
            }
        }
    }
    (
        "Por verificar",
        "Respuesta incierta. Verifica antes de reintentar.".into(),
    )
}

async fn claim(db: &mut SqliteConnection) -> Result<Option<V>> {
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
    let at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let data:Option<String>=sqlx::query_scalar("SELECT json_set(data,'$.id',id) FROM records WHERE kind='message' AND json_extract(data,'$.mode')='Automática' AND json_extract(data,'$.status')='Pendiente' AND json_extract(data,'$.start')<=? AND json_extract(data,'$.stop')>? ORDER BY id LIMIT 1").bind(&at[11..16]).bind(&at[11..16]).fetch_optional(&mut *tx).await.map_err(err)?;
    let Some(raw) = data else { return Ok(None) };
    let mut a: V = serde_json::from_str(&raw).map_err(err)?;
    a["status"] = "En proceso".into();
    a["updated"] = at.into();
    a["attempt"] = security::token().into();
    save(&mut tx, &a).await?;
    security::log(
        &mut tx,
        "PowerGym",
        "dispatch",
        "Solicitud de WhatsApp",
        n(&a, "id"),
    )
    .await?;
    tx.commit().await.map_err(err)?;
    Ok(Some(a))
}
pub async fn dispatch(app: tauri::AppHandle) -> Result<()> {
    if credentials().is_none() {
        return Ok(());
    }
    let state = app.state::<Mutex<Gym>>();
    for _ in 0..20 {
        let job = {
            let mut g = state.lock().await;
            if g.user == 0 || g.dir.is_none() {
                break;
            }
            claim(&mut g.db).await?
        };
        let Some(mut a) = job else { break };
        let (status, detail) = send(&a).await;
        let mut g = state.lock().await;
        let mut tx = g.db.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
        a["status"] = status.into();
        a["detail"] = detail.into();
        a["updated"] = Local::now().format("%Y-%m-%d %H:%M:%S").to_string().into();
        let updated=sqlx::query("UPDATE records SET data=? WHERE kind='message' AND id=? AND json_extract(data,'$.attempt')=?").bind(a.to_string()).bind(n(&a,"id")).bind(s(&a,"attempt")).execute(&mut *tx).await.map_err(err)?;
        if updated.rows_affected() > 0 {
            security::log(&mut tx, "PowerGym", "dispatch", status, n(&a, "id")).await?
        }
        tx.commit().await.map_err(err)?;
    }
    Ok(())
}
