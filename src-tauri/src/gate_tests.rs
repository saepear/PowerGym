use super::*;
use chrono::{Duration, NaiveDateTime};

fn instant(t: &str) -> NaiveDateTime {
    NaiveDateTime::parse_from_str(t, "%Y-%m-%d %H:%M:%S").unwrap()
}
fn sample() -> Vec<V> {
    let mut r = vec![json!({"kind":"settings","capacity":50})];
    for id in 1..=51 {
        r.push(json!({"kind":"member","id":id,"name":format!("Socio {id}"),"doc":id.to_string(),"code":format!("R{id}")}));
        r.push(json!({"kind":"sub","id":100+id,"member":id,"name":"P","limit":1,"used":0,"start":"2026-01-01","end":"2026-01-31"}));
    }
    r
}
fn scan(r: &mut Vec<V>, c: &V, doc: &str, now: NaiveDateTime) -> V {
    let mut changes = vec![];
    let mut result = gate::record(r, &json!({"doc":doc}), now, c, true, &mut changes).unwrap();
    for (_, change) in changes {
        *r.iter_mut().find(|a| a["id"] == change["id"]).unwrap() = change.clone();
    }
    if result["status"] != "Ignorado" {
        result["kind"] = "access".into();
        result["at"] = now.format("%Y-%m-%d %H:%M:%S").to_string().into();
        r.insert(0, result.clone());
    }
    result
}

#[test]
fn rush_hour_alternating_cards_and_last_visit() {
    let mut r = sample();
    let c = gate::config(&[]);
    let t = instant("2026-01-31 23:58:00");
    for id in 1..=50 {
        let a = scan(&mut r, &c, &id.to_string(), t);
        assert_eq!(a["status"], "Entrada");
        assert_eq!(a["warning"], true);
    }
    assert_eq!(scan(&mut r, &c, "51", t)["reason"], "Aforo completo");
    for i in 0..60 {
        assert_eq!(
            scan(
                &mut r,
                &c,
                if i % 2 == 0 { "R1" } else { "2" },
                t + Duration::seconds(29)
            )["status"],
            "Ignorado"
        );
    }
    assert_eq!(rows(&r, "access").count(), 51);
    assert_eq!(
        scan(&mut r, &c, "R1", t + Duration::seconds(30))["status"],
        "Salida"
    );
    assert_eq!(
        scan(&mut r, &c, "1", t + Duration::seconds(61))["reason"],
        "Sin visitas disponibles"
    );
    let after = t + Duration::minutes(4);
    let out = scan(&mut r, &c, "2", after);
    assert_eq!(out["minutes"], 4);
    assert_eq!(out["status"], "Salida");
    assert_eq!(
        scan(&mut r, &c, "2", after + Duration::minutes(1))["reason"],
        "Membresía vencida"
    );
    assert_eq!(rows(&r, "sub").map(|a| n(a, "used")).sum::<i64>(), 50);
}

#[test]
fn dedicated_modes_and_corrections() {
    let mut r = sample();
    let mut c = gate::config(&[]);
    let t = instant("2026-01-12 10:00:00");
    c["mode"] = "Solo salidas".into();
    assert_eq!(scan(&mut r, &c, "1", t)["reason"], "Sin entrada previa");
    c["mode"] = "Solo entradas".into();
    assert_eq!(scan(&mut r, &c, "1", t)["status"], "Entrada");
    assert_eq!(
        scan(&mut r, &c, "1", t + Duration::minutes(1))["status"],
        "Denegado"
    );
    let mut v = json!({"doc":"1","direction":"Salida","reason":"Error de lectura"});
    assert!(gate::record(&r, &v, t, &c, true, &mut vec![]).is_err());
    v["confirmed"] = true.into();
    assert!(gate::record(&r, &v, t, &c, false, &mut vec![]).is_err());
    assert_eq!(
        gate::record(&r, &v, t, &c, true, &mut vec![]).unwrap()["status"],
        "Salida"
    );
    assert!(gate::validate(&c).is_ok());
    c["delay"] = 0.into();
    assert!(gate::validate(&c).is_err());
}

#[tokio::test]
async fn pending_visits_restart_and_all_day() {
    let mut g = Gym::open(None).await.unwrap();
    let mut c = gate::config(&[]);
    let mut r = sample();
    let t = instant("2026-01-12 21:00:00");
    scan(&mut r, &c, "1", t);
    gate::sweep(&mut g.db, &mut r, t + Duration::minutes(89), &c)
        .await
        .unwrap();
    assert_eq!(r[0]["status"], "Entrada");
    gate::sweep(&mut g.db, &mut r, t + Duration::days(1), &c)
        .await
        .unwrap();
    assert_eq!(r[0]["op"], "auto_close");
    assert_eq!(r[1]["at"], "2026-01-12 22:30:00");
    assert!(r[1]["minutes"].is_null());
    gate::sweep(&mut g.db, &mut r, t + Duration::days(2), &c)
        .await
        .unwrap();
    assert_eq!(rows(&r, "access").count(), 2);
    c["allDay"] = true.into();
    scan(&mut r, &c, "2", t);
    gate::sweep(&mut g.db, &mut r, t + Duration::hours(5), &c)
        .await
        .unwrap();
    assert_eq!(r[0]["status"], "Entrada");
    gate::sweep(&mut g.db, &mut r, t + Duration::hours(6), &c)
        .await
        .unwrap();
    assert_eq!(r[1]["at"], "2026-01-13 03:00:00");
}

#[tokio::test]
async fn simultaneous_devices_and_database_reopen() {
    let path = std::env::temp_dir().join(format!("powergym-test-{}", security::token()));
    let mut g = Gym::open(Some(path.clone())).await.unwrap();
    g.run(
        "setup",
        json!({"name":"Test","password":"sample-only","capacity":5}),
    )
    .await
    .unwrap();
    let uid = g.user;
    let member = g
        .run(
            "member",
            json!({"name":"Test","doc":"345","code":"RFID345"}),
        )
        .await
        .unwrap()["target"]
        .clone();
    let plan = g
        .run("plan", json!({"name":"P","days":2,"price":100,"limit":2}))
        .await
        .unwrap()["target"]
        .clone();
    g.run(
        "subscribe",
        json!({"member":member,"plan":plan,"paid":0,"discount":0}),
    )
    .await
    .unwrap();
    let mut c = gate::config(&[]);
    c["volume"] = 35.into();
    c["allDay"] = true.into();
    g.run("gate_settings", c).await.unwrap();
    g.run("settings", json!({"capacity":7})).await.unwrap();
    let mut other = Gym::open(Some(path.clone())).await.unwrap();
    other.user = uid;
    let (a, b) = tokio::join!(
        g.run("access", json!({"doc":"345"})),
        other.run("access", json!({"doc":"RFID345"}))
    );
    let results = [
        a.unwrap()["result"]["status"].clone(),
        b.unwrap()["result"]["status"].clone(),
    ];
    assert!(
        results.contains(&json!("Entrada")) && results.contains(&json!("Ignorado")),
        "{results:?}"
    );
    g.db.close().await.unwrap();
    other.db.close().await.unwrap();
    let mut reopened = Gym::open(Some(path.clone())).await.unwrap();
    let state = reopened
        .run("login", json!({"name":"Test","password":"sample-only"}))
        .await
        .unwrap();
    assert_eq!(state["gate"]["volume"], 35);
    assert_eq!(state["data"]["member"][0]["inside"], true);
    assert_eq!(state["data"]["sub"][0]["used"], 1);
    assert_eq!(state["data"]["access"].as_array().unwrap().len(), 1);
    reopened.db.close().await.unwrap();
    std::fs::remove_dir_all(path).unwrap();
}

#[tokio::test]
async fn kiosk_privacy_and_access_permissions() {
    let mut g = Gym::open(None).await.unwrap();
    g.run(
        "setup",
        json!({"name":"Admin","password":"sample-only","capacity":8}),
    )
    .await
    .unwrap();
    g.run(
        "member",
        json!({"name":"Prueba Privada","doc":"000","photo":"data:image/png;base64,AA=="}),
    )
    .await
    .unwrap();
    let a = g.run("access", json!({"doc":"000"})).await.unwrap();
    assert!(a["result"]["photo"].is_string());
    assert!(a["data"]["access"][0].get("photo").is_none());
    g.run(
        "user",
        json!({"name":"K","password":"sample-only","role":"Quiosco"}),
    )
    .await
    .unwrap();
    let receptionist = g
        .run(
            "user",
            json!({"name":"R","password":"sample-only","role":"Recepción"}),
        )
        .await
        .unwrap()["target"]
        .clone();
    g.run(
        "permissions",
        json!({"id":receptionist,"denied":["access"]}),
    )
    .await
    .unwrap();
    g.run("login", json!({"name":"K","password":"sample-only"}))
        .await
        .unwrap();
    let a = g.run("access", json!({"doc":"000"})).await.unwrap();
    assert_eq!(a["result"]["name"], "Prueba");
    assert!(
        a["result"]["member"].is_null()
            && a["result"]["photo"].is_null()
            && a["data"]["access"].is_null()
    );
    assert!(g.run("gate_settings", gate::config(&[])).await.is_err());
    assert!(g.run("logout", json!({})).await.is_err());
    g.run("logout", json!({"current":"sample-only"}))
        .await
        .unwrap();
    g.run("login", json!({"name":"R","password":"sample-only"}))
        .await
        .unwrap();
    assert!(g.run("access", json!({"doc":"000"})).await.is_err());
    assert!(g.run("gate_settings", gate::config(&[])).await.is_err());
}

#[test]
fn smart_threshold_and_fixed_modes() {
    let mut r = sample();
    let mut c = gate::config(&[]);
    let start = instant("2026-01-12 09:00:00");
    scan(&mut r, &c, "1", start);
    let check = |secs, config: &V| {
        let mut changes = vec![];
        let a = gate::record(
            &r,
            &json!({"doc":"R1"}),
            start + Duration::seconds(secs),
            config,
            true,
            &mut changes,
        )
        .unwrap();
        assert!(changes.is_empty());
        a["status"].clone()
    };
    assert_eq!(check(7199, &c), "Salida");
    assert_eq!(check(7200, &c), "Confirmar");
    c["ask_minutes"] = 90.into();
    assert_eq!(check(5400, &c), "Confirmar");
    c["mode"] = "Solo entradas".into();
    assert_eq!(check(9000, &c), "Denegado");
    c["mode"] = "Solo salidas".into();
    assert_eq!(check(9000, &c), "Salida");
    c["ask_minutes"] = 0.into();
    assert!(gate::validate(&c).is_err());
}

#[tokio::test]
async fn confirmed_reentry_at_capacity_timeout_and_replay() {
    let mut g = Gym::open(None).await.unwrap();
    g.run(
        "setup",
        json!({"name":"Admin","password":"sample-only","capacity":1}),
    )
    .await
    .unwrap();
    let member = g
        .run("member", json!({"name":"Prueba","doc":"123"}))
        .await
        .unwrap()["target"]
        .clone();
    let plan = g
        .run("plan", json!({"name":"P","days":30,"price":100,"limit":1}))
        .await
        .unwrap()["target"]
        .clone();
    g.run(
        "subscribe",
        json!({"member":member,"plan":plan,"paid":0,"discount":0}),
    )
    .await
    .unwrap();
    let mut c = gate::config(&[]);
    c["allDay"] = true.into();
    g.run("gate_settings", c).await.unwrap();
    let seed = |hours: i64| json!({"at":(Local::now()-Duration::hours(hours)).format("%Y-%m-%d %H:%M:%S").to_string(),"member":member,"name":"Prueba","status":"Entrada"});
    sqlx::query("INSERT INTO records(kind,data) VALUES('access',?)")
        .bind(seed(3).to_string())
        .execute(&mut g.db)
        .await
        .unwrap();
    let ask = json!({"doc":"123"});
    let first = g.run("access", ask.clone()).await.unwrap();
    assert_eq!(first["result"]["status"], "Confirmar");
    assert_eq!(first["data"]["access"].as_array().unwrap().len(), 1);
    let answer = |a: &V, choice: &str| json!({"ticket":a["result"]["ticket"],"choice":choice});
    g.pending_gate.as_mut().unwrap().issued -= std::time::Duration::from_secs(11);
    assert!(g.run("access", answer(&first, "Salida")).await.is_err());
    let second = g.run("access", ask.clone()).await.unwrap();
    g.run("access", answer(&second, "Cancelar")).await.unwrap();
    assert!(g.run("access", answer(&second, "Entrada")).await.is_err());
    let third = g.run("access", ask.clone()).await.unwrap();
    assert_eq!(third["data"]["access"].as_array().unwrap().len(), 1);
    assert_eq!(third["data"]["sub"][0]["used"], 0);
    let response = answer(&third, "Entrada");
    let entered = g.run("access", response.clone()).await.unwrap();
    assert_eq!(entered["result"]["status"], "Entrada");
    assert_eq!(entered["data"]["access"][1]["source"], "Salida olvidada");
    assert!(entered["data"]["access"][1]["minutes"].is_null());
    assert_eq!(entered["data"]["member"][0]["inside"], true);
    assert_eq!(entered["data"]["sub"][0]["used"], 1);
    assert!(g.run("access", response).await.is_err());
    assert_eq!(
        g.run("access", ask).await.unwrap()["result"]["status"],
        "Ignorado"
    );
}

#[test]
fn stale_or_exhausted_visit_confirmation() {
    let mut r = sample();
    let c = gate::config(&[]);
    let start = instant("2026-01-12 09:00:00");
    scan(&mut r, &c, "1", start);
    r[0]["id"] = 500.into();
    let now = start + Duration::hours(3);
    let me = json!({"role":"Quiosco","id":10});
    let mut pending = None;
    let mut changes = vec![];
    let prompt = gate::handle(
        &r,
        &json!({"doc":"1"}),
        now,
        &c,
        &me,
        &mut pending,
        &mut changes,
    )
    .unwrap();
    let answer = json!({"ticket":prompt["ticket"],"choice":"Entrada"});
    r[0]["id"] = 501.into();
    assert!(gate::handle(&r, &answer, now, &c, &me, &mut pending, &mut changes).is_err());
    assert!(changes.is_empty());
    let prompt = gate::handle(
        &r,
        &json!({"doc":"1"}),
        now,
        &c,
        &me,
        &mut pending,
        &mut changes,
    )
    .unwrap();
    let answer = json!({"ticket":prompt["ticket"],"choice":"Entrada"});
    let denied = gate::handle(&r, &answer, now, &c, &me, &mut pending, &mut changes).unwrap();
    assert_eq!(denied["reason"], "Sin visitas disponibles");
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].1["source"], "Salida olvidada");
}
