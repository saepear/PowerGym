use super::*;
use chrono::{Duration, NaiveDateTime};
use std::collections::HashSet;

pub fn coach_access(me: &V, trainer: i64) -> bool {
    me["role"] == "Administrador"
        || (me["role"] == "Entrenador" && trainer > 0 && n(me, "trainer") == trainer)
}
pub fn pupil<'a>(r: &'a [V], me: &V, id: i64) -> Result<&'a V> {
    let m = find(r, "member", id)?;
    if !coach_access(me, n(m, "trainer")) {
        return Err("Este alumno no está asignado a tu perfil".into());
    }
    Ok(m)
}
pub fn link(r: &[V], account: &mut V, v: &V) -> Result<()> {
    let trainer =
        num(v, "trainer", 1, i64::MAX).map_err(|_| "Selecciona la ficha de entrenador")?;
    find(r, "trainer", trainer)?;
    if rows(r, "user").any(|u| {
        u["role"] == "Entrenador" && n(u, "trainer") == trainer && n(u, "id") != n(account, "id")
    }) {
        return Err("El entrenador ya tiene una cuenta vinculada".into());
    }
    account["trainer"] = trainer.into();
    account["physical"] = (v["physical"] == true).into();
    Ok(())
}
pub fn scope(r: &mut Vec<V>, user: &mut V) {
    let coach = user["role"] == "Entrenador";
    let admin = user["role"] == "Administrador";
    let trainer = n(user, "trainer");
    if !admin && !(coach && trainer > 0) {
        user["physical"] = false.into();
    }
    if !coach {
        if !admin {
            r.retain(|x| x["kind"] != "session");
        }
        return;
    }
    let own = |x: &V| trainer > 0 && n(x, "trainer") == trainer;
    let pupils: HashSet<_> = rows(r, "member")
        .filter(|m| own(m))
        .map(|m| n(m, "id"))
        .collect();
    let classes: HashSet<_> = rows(r, "class")
        .filter(|c| own(c))
        .map(|c| n(c, "id"))
        .collect();
    r.retain_mut(|x| match s(x, "kind") {
        "trainer" => n(x, "id") == trainer,
        "member" | "class" => own(x),
        "session" => own(x) && pupils.contains(&n(x, "member")),
        "routine" | "progress" => pupils.contains(&n(x, "member")),
        "reserve" => classes.contains(&n(x, "class")) && pupils.contains(&n(x, "member")),
        "sub" => {
            let mut group = Vec::new();
            let holder = n(x, "member");
            if pupils.contains(&holder) {
                group.push(holder);
            }
            for id in x["members"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(V::as_i64)
            {
                if id != holder && pupils.contains(&id) {
                    group.push(id);
                }
            }
            if group.is_empty() {
                return false;
            }
            x["member"] = group[0].into();
            x["members"] = group.into();
            true
        }
        _ => true,
    });
}
pub fn routine(v: &V, me: &V) -> Result<V> {
    let exercises = v["exercises"]
        .as_array()
        .filter(|a| (1..=80).contains(&a.len()))
        .ok_or("Añade entre 1 y 80 ejercicios")?;
    let mut lines = vec![];
    for x in exercises {
        let name = need(x, "exercise")?;
        let weekday = num(x, "weekday", 0, 6)?;
        let sets = num(x, "sets", 1, 100)?;
        let reps = num(x, "reps", 1, 10000)?;
        let rest = num(x, "rest", 0, 3600)?;
        let load = if x["load"].is_null() {
            None
        } else {
            Some(
                x["load"]
                    .as_f64()
                    .filter(|w| (0.0..=2000.0).contains(w))
                    .ok_or("Carga inválida")?,
            )
        };
        lines.push(json!({"weekday":weekday,"exercise":name,"sets":sets,"reps":reps,"rest":rest,"load":load,"note":s(x,"note")}));
    }
    Ok(
        json!({"name":need(v,"name")?,"member":v["member"],"exercises":lines,"details":s(v,"details"),"author":me["name"]}),
    )
}
pub fn measure(v: &V, today: NaiveDate) -> Result<V> {
    let date = if s(v, "measured").is_empty() {
        today
    } else {
        day(s(v, "measured"))?
    };
    if date > today {
        return Err("La medición no puede ser futura".into());
    }
    let mut record =
        json!({"member":v["member"],"details":s(v,"details"),"measured":date.to_string()});
    let mut count = 0;
    for (key, max) in [
        ("kg", 999.),
        ("height", 300.),
        ("fat", 100.),
        ("waist", 500.),
        ("hip", 500.),
        ("chest", 500.),
        ("arm", 250.),
        ("thigh", 300.),
    ] {
        if v[key].is_null() {
            continue;
        }
        let value = v[key]
            .as_f64()
            .filter(|x| *x > 0. && *x <= max)
            .ok_or("Comprueba las medidas. Usa valores positivos y un porcentaje de hasta 100.")?;
        record[key] = value.into();
        count += 1;
    }
    if count == 0 {
        return Err("Registra al menos una medida".into());
    }
    Ok(record)
}
fn start(x: &V) -> Result<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s(x, "date"), "%Y-%m-%dT%H:%M")
        .map_err(|_| "Fecha u hora inválida".into())
}
pub fn schedule(r: &[V], v: &V, me: &V, personal: bool) -> Result<Vec<V>> {
    let trainer = n(v, "trainer");
    if !coach_access(me, trainer) {
        return Err("Solo puedes programar tu propia agenda".into());
    }
    if trainer != 0 {
        find(r, "trainer", trainer)?;
    }
    let duration = num(v, "duration", 5, 480)?;
    let first = start(v)?;
    let count = num(v, "weeks", 1, 12)?;
    let mut base = json!({"trainer":trainer,"name":need(v,"name")?,"duration":duration});
    if personal {
        let m = pupil(r, me, n(v, "member"))?;
        if trainer == 0 || n(m, "trainer") != trainer {
            return Err("Selecciona un alumno del entrenador".into());
        }
        base["member"] = m["id"].clone();
    } else {
        base["capacity"] = num(v, "capacity", 1, 10000)?.into();
    }
    let mut result = vec![];
    for week in 0..count {
        let date = first + Duration::weeks(week);
        let end = date + Duration::minutes(duration);
        if date.date() != end.date() {
            return Err("La sesión debe terminar el mismo día".into());
        }
        if trainer != 0 {
            for event in rows(r, "class")
                .chain(rows(r, "session"))
                .filter(|x| n(x, "trainer") == trainer && x["cancelled"] != true)
            {
                if let Ok(other) = start(event) {
                    if date < other + Duration::minutes(event["duration"].as_i64().unwrap_or(60))
                        && other < end
                    {
                        return Err(format!(
                            "Horario ocupado el {} · {}",
                            other.format("%d/%m/%Y a las %H:%M"),
                            s(event, "name")
                        ));
                    }
                }
            }
        }
        base["date"] = date.format("%Y-%m-%dT%H:%M").to_string().into();
        result.push(base.clone());
    }
    Ok(result)
}
pub fn attendance(r: &mut [V]) {
    let mut counts = std::collections::HashMap::new();
    for b in rows(r, "reserve").filter(|x| x["cancelled"] != true) {
        let (confirmed, waiting) = counts.entry(n(b, "class")).or_insert((0, 0));
        if b["waiting"] == true {
            *waiting += 1
        } else {
            *confirmed += 1
        }
    }
    for c in r.iter_mut().filter(|x| x["kind"] == "class") {
        let (confirmed, waiting) = counts.get(&n(c, "id")).copied().unwrap_or_default();
        c["occupancy"] = confirmed.into();
        c["waiting"] = waiting.into();
    }
}
