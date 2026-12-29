use super::*;

macro_rules! run {
    ($g:expr,$o:expr,$v:tt) => {
        $g.run($o, json!($v)).await.unwrap()
    };
}
#[tokio::test]
async fn trainer_scope_and_measurements() {
    let mut g = Gym::open(None).await.unwrap();
    run!(g,"setup",{"name":"A","password":"credentials","capacity":80});
    let t = run!(g,"trainer",{"name":"T"})["target"].clone();
    let m = run!(g,"member",{"name":"M","trainer":t,"doc":"1"})["target"].clone();
    let other = run!(g,"member",{"name":"Other","doc":"2"})["target"].clone();
    run!(g,"progress",{"member":other,"kg":71});
    run!(g,"routine",{"member":other,"name":"Private","exercises":[{"exercise":"Press","weekday":0,"sets":3,"reps":10,"rest":60}]});
    let u=run!(g,"user",{"name":"Coach","role":"Entrenador","trainer":t,"password":"credentials","physical":true})["target"].clone();
    let login = run!(g,"login",{"name":"Coach","password":"credentials"});
    assert_eq!(login["data"]["member"].as_array().unwrap().len(), 1);
    assert_eq!(login["data"]["member"][0]["id"], m);
    assert!(login["data"]["progress"].is_null() && login["data"]["routine"].is_null());
    assert!(g
        .run("progress", json!({"member":other,"kg":71}))
        .await
        .is_err());
    assert!(g
        .run("progress", json!({"member":m,"fat":101}))
        .await
        .is_err());
    assert!(g
        .run("progress", json!({"member":m,"details":"No measurements"}))
        .await
        .is_err());
    assert!(g
        .run(
            "progress",
            json!({"member":m,"waist":75,"measured":"2999-01-01"})
        )
        .await
        .is_err());
    let stats = run!(g,"progress",{"member":m,"waist":75.5});
    assert!(stats["data"]["progress"][0]["kg"].is_null());
    let mut v = json!({"member":other,"name":"Fuerza","exercises":[{"exercise":"Press","weekday":0,"sets":3,"reps":10,"rest":60}]});
    assert!(g.run("routine", v.clone()).await.is_err());
    v["member"] = m.clone();
    g.run("routine", v.clone()).await.unwrap();
    v["exercises"][0]["sets"] = 0.into();
    assert!(g.run("routine", v).await.is_err());
    run!(g,"login",{"name":"A","password":"credentials"});
    run!(g,"link",{"id":u,"trainer":t,"physical":false});
    let denied = run!(g,"login",{"name":"Coach","password":"credentials"});
    assert!(denied["data"]["progress"].is_null());
    assert!(g
        .run("progress", json!({"member":m,"kg":71}))
        .await
        .is_err());
    run!(g,"login",{"name":"A","password":"credentials"});
    run!(g,"member",{"id":m,"name":"M","doc":"1","trainer":0});
    let empty = run!(g,"login",{"name":"Coach","password":"credentials"});
    assert!(empty["data"]["member"].is_null() && empty["data"]["routine"].is_null());
}
#[tokio::test]
async fn weekly_schedule_and_standby() {
    let mut g = Gym::open(None).await.unwrap();
    run!(g,"setup",{"name":"A","password":"credentials","capacity":80});
    let t = run!(g,"trainer",{"name":"T"})["target"].clone();
    let a = run!(g,"member",{"name":"A","trainer":t,"doc":"1"})["target"].clone();
    let b = run!(g,"member",{"name":"B","doc":"2"})["target"].clone();
    let c = run!(g,"member",{"name":"C","doc":"3"})["target"].clone();
    let class = run!(g,"class",{"name":"X","trainer":t,"date":"2030-05-08T10:00","duration":60,"capacity":1,"weeks":2});
    let id = class["target"].clone();
    assert_eq!(class["data"]["class"][0]["date"], "2030-05-15T10:00");
    assert!(g.run("session",json!({"trainer":t,"member":a,"date":"2030-05-01T09:30","duration":45,"weeks":2,"name":"Conflict"})).await.is_err());
    assert!(run!(g, "read", {})["data"]["session"].is_null());
    run!(g,"session",{"trainer":t,"member":a,"date":"2030-05-08T09:00","duration":60,"weeks":1,"name":"Individual"});
    for member in [&a, &b, &c] {
        run!(g,"reserve",{"class":id,"member":member});
    }
    let res = run!(g,"reserve",{"class":id,"member":a});
    assert_eq!(res["data"]["reserve"][0]["member"], b);
    assert_eq!(res["data"]["reserve"][0]["waiting"], false);
    assert_eq!(res["data"]["class"][1]["occupancy"], 1);
    assert_eq!(res["data"]["class"][1]["waiting"], 1);
    let cancelled = run!(g,"cancel_event",{"event":"class","id":id});
    assert!(cancelled["data"]["reserve"]
        .as_array()
        .unwrap()
        .iter()
        .all(|x| x["cancelled"] == true));
    assert!(g
        .run("reserve", json!({"class":id,"member":a}))
        .await
        .is_err());
}
