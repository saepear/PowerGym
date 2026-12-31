use super::*;
#[tokio::test]
async fn history_volume() {
    let mut g = Gym::open(None).await.unwrap();
    g.run(
        "setup",
        json!({"name":"Admin","password":"onlytesting","capacity":100}),
    )
    .await
    .unwrap();
    let id = g
        .run("member", json!({"name":"Ana","doc":"123"}))
        .await
        .unwrap()["target"]
        .as_i64()
        .unwrap();
    for kind in ["audit", "access"] {
        sqlx::query("WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<20000)
 INSERT INTO records(kind,data) SELECT ?,json_object('at','2020-01-01 12:00:00','member',?,'status',CASE WHEN i%2=0 THEN 'Salida' ELSE 'Entrada' END,'name','Acción '||i,'actor','Recepción') FROM seq").bind(kind).bind(id).execute(&mut g.db).await.unwrap();
    }
    for _ in 0..3 {
        let clock = std::time::Instant::now();
        let state = g.run("read", json!({})).await.unwrap();
        let bytes = serde_json::to_vec(&state).unwrap().len();
        eprintln!("read + JSON: {:?}, {} bytes", clock.elapsed(), bytes);
        assert!(bytes < 20000);
        assert_eq!(state["data"]["member"][0]["inside"], false);
    }

    let filter = json!({"kind":"audit","q":"accion","conditions":{"actor":"Recepción"},"from":"2020-01-01","to":"2020-01-01","limit":10,"offset":10,"expanded":true});
    let page = g.run("history", filter.clone()).await.unwrap();
    assert_eq!(page["total"], 20000);
    assert_eq!(page["items"][0]["name"], "Acción 19990");
    assert_eq!(page["items"].as_array().unwrap().len(), 10);
    assert!(g
        .run("history", json!({"kind":"user","limit":10,"offset":0}))
        .await
        .is_err());
    let member = json!({"kind":"access","member":id,"limit":25,"offset":0,"sort":"at"});
    assert_eq!(
        g.run("history", member.clone()).await.unwrap()["total"],
        20000
    );
    let now = Local::now().format("%Y-%m-%d 10:00:00").to_string();
    sqlx::query("WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<36) INSERT INTO records(kind,data) SELECT 'access',json_object('member',?,'at',?,'status',CASE WHEN i%2=0 THEN 'Salida' ELSE 'Entrada' END) FROM seq").bind(id).bind(now).execute(&mut g.db).await.unwrap();
    let state = g.run("read", json!({})).await.unwrap();
    assert_eq!(state["attendance"]["daily"]["Salida"], 18);
    assert_eq!(state["attendance"]["hours"][0][5], 18);
    assert_eq!(state["attendance"]["counts"][id.to_string()], 18);
    assert_eq!(state["data"]["access"].as_array().unwrap().len(), 10);
    g.run(
        "user",
        json!({"name":"Desk","role":"Recepción","password":"onlytesting"}),
    )
    .await
    .unwrap();
    g.run("login", json!({"name":"Desk","password":"onlytesting"}))
        .await
        .unwrap();
    assert!(g.run("history", filter).await.is_err());
    assert_eq!(
        g.run("history", member.clone()).await.unwrap()["total"],
        20036
    );
    g.run("logout", json!({})).await.unwrap();
    assert!(g.run("history", member).await.is_err());
}
