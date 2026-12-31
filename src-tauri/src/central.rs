//! PostgreSQL is authoritative. Each branch has a disposable in-memory projection
//! so that local and central commands execute exactly the same business rules.
use super::*;
use axum::{
    extract::{DefaultBodyLimit, State},
    routing::post,
    Json, Router,
};
use sqlx::{PgConnection, PgPool, Sqlite};
use std::{collections::HashMap, sync::Arc, time::Instant};
fn storage(_: sqlx::Error) -> String {
    "Error de almacenamiento central. Comprueba el estado antes de repetir la operación.".into()
}
type Shared = Arc<Central>;
struct Central {
    pool: PgPool,
    key: String,
    sessions: Mutex<HashMap<String, Session>>,
    cache: Mutex<HashMap<String, Arc<Mutex<Option<(i64, Gym)>>>>>,
}
struct Session {
    branch: String,
    uid: i64,
    hash: String,
    epoch: i64,
    started: Instant,
    pending: Option<gate::Pending>,
}
async fn track(g: &mut Gym) -> Result<()> {
    sqlx::raw_sql("CREATE TEMP TABLE dirty(id INTEGER PRIMARY KEY);
 CREATE TEMP TABLE files(member INTEGER,kind TEXT,PRIMARY KEY(member,kind));
 CREATE TEMP TRIGGER added AFTER INSERT ON records BEGIN INSERT OR IGNORE INTO dirty VALUES(new.id); END;
 CREATE TEMP TRIGGER edited AFTER UPDATE ON records BEGIN INSERT OR IGNORE INTO dirty VALUES(new.id); END;
 CREATE TEMP TRIGGER attached AFTER INSERT ON media BEGIN INSERT OR REPLACE INTO files VALUES(new.member,new.kind); END;").execute(&mut g.db).await.map_err(storage)?;
    Ok(())
}
async fn load(db: &mut PgConnection, b: &str) -> Result<Gym> {
    let mut g = Gym::open(None).await?;
    let mut tx = g.db.begin().await.map_err(storage)?;
    // Bound cold-start memory. Attachments stay in PostgreSQL until requested.
    let mut cursor = 0i64;
    loop {
        let batch = sqlx::query_as::<_, (i64, String, String)>(
            "SELECT id,kind,data FROM pgym_record WHERE branch=$1 AND id>$2 ORDER BY id LIMIT 250",
        )
        .bind(b)
        .bind(cursor)
        .fetch_all(&mut *db)
        .await
        .map_err(storage)?;
        let Some(last) = batch.last() else { break };
        cursor = last.0;
        let mut insert = sqlx::QueryBuilder::<Sqlite>::new("INSERT INTO records(id,kind,data) ");
        insert.push_values(batch, |mut row, (id, k, d)| {
            row.push_bind(id).push_bind(k).push_bind(d);
        });
        insert.build().execute(&mut *tx).await.map_err(storage)?;
    }
    for (id, t) in
        sqlx::query_as::<_, (i64, i64)>("SELECT account,stamp FROM pgym_failure WHERE branch=$1")
            .bind(b)
            .fetch_all(&mut *db)
            .await
            .map_err(storage)?
    {
        sqlx::query("INSERT INTO failures VALUES(?,?)")
            .bind(id)
            .bind(t)
            .execute(&mut *tx)
            .await
            .map_err(storage)?;
    }
    tx.commit().await.map_err(storage)?;
    track(&mut g).await?;
    Ok(g)
}
async fn save(db: &mut PgConnection, b: &str, g: &mut Gym, op: &str) -> Result<bool> {
    let changes = sqlx::query_as::<_, (i64, String, String)>(
        "SELECT id,kind,data FROM records JOIN dirty USING(id)",
    )
    .fetch_all(&mut g.db)
    .await
    .map_err(storage)?;
    let auth = matches!(op, "login" | "recover");
    let dirty = !changes.is_empty() || auth;
    // Reader activity and login attempts should not invalidate a sale in progress.
    let barrier = !matches!(op, "login" | "logout" | "access" | "chat" | "read" | "poll");
    for (id, k, d) in changes {
        sqlx::query("INSERT INTO pgym_record VALUES($1,$2,$3,$4) ON CONFLICT(branch,id) DO UPDATE SET data=excluded.data").bind(b).bind(id).bind(k).bind(d).execute(&mut *db).await.map_err(storage)?;
    }
    for (id, k, d) in sqlx::query_as::<_, (i64, String, String)>(
        "SELECT member,kind,body FROM media JOIN files USING(member,kind)",
    )
    .fetch_all(&mut g.db)
    .await
    .map_err(storage)?
    {
        sqlx::query("INSERT INTO pgym_media VALUES($1,$2,$3,$4) ON CONFLICT(branch,member,kind) DO UPDATE SET body=excluded.body").bind(b).bind(id).bind(k).bind(d).execute(&mut *db).await.map_err(storage)?;
    }
    if auth {
        sqlx::query("DELETE FROM pgym_failure WHERE branch=$1")
            .bind(b)
            .execute(&mut *db)
            .await
            .map_err(storage)?;
        for (id, t) in sqlx::query_as::<_, (i64, i64)>("SELECT account,stamp FROM failures")
            .fetch_all(&mut g.db)
            .await
            .map_err(storage)?
        {
            sqlx::query("INSERT INTO pgym_failure VALUES($1,$2,$3)")
                .bind(b)
                .bind(id)
                .bind(t)
                .execute(&mut *db)
                .await
                .map_err(storage)?;
        }
    }
    sqlx::raw_sql("DELETE FROM dirty;DELETE FROM files;DELETE FROM media")
        .execute(&mut g.db)
        .await
        .map_err(storage)?;
    if dirty {
        sqlx::query("UPDATE pgym_branch SET revision=revision+1,barrier=CASE WHEN $2 THEN revision+1 ELSE barrier END WHERE code=$1")
            .bind(b).bind(barrier)
            .execute(db)
            .await
            .map_err(storage)?;
    }
    Ok(dirty)
}
fn code(v: &V) -> Result<&str> {
    let b = need(v, "branch")?;
    if b.len() > 32
        || !b
            .bytes()
            .all(|x| x.is_ascii_lowercase() || x.is_ascii_digit() || x == b'-')
    {
        return Err("Código de sede inválido. Usa minúsculas, dígitos o guiones.".into());
    }
    Ok(b)
}
impl Central {
    async fn manage(&self, v: &V, import: Option<PathBuf>) -> Result<V> {
        if s(v, "key") != self.key {
            return Err("Acceso central denegado".into());
        }
        let action = s(v, "action");
        if action != "list" {
            let b = code(v)?;
            let label = need(v, "label")?;
            if label.chars().count() > 80 {
                return Err("Nombre demasiado largo".into());
            }
            let mut tx = self.pool.begin().await.map_err(storage)?;
            match action {
                "create" => {
                    sqlx::query("INSERT INTO pgym_branch(code,name) VALUES($1,$2)")
                        .bind(b)
                        .bind(label)
                        .execute(&mut *tx)
                        .await
                        .map_err(|_| "No se pudo crear la sede. Revisa que el código sea único.")?;
                    let mut g = Gym::open(None).await?;
                    track(&mut g).await?;
                    if let Some(path) = import {
                        let mut source = SqliteConnection::connect_with(
                            &SqliteConnectOptions::new().filename(path).read_only(true),
                        )
                        .await
                        .map_err(storage)?;
                        let mut src = source.begin().await.map_err(storage)?;
                        for (id, k, d) in sqlx::query_as::<_, (i64, String, String)>(
                            "SELECT id,kind,data FROM records",
                        )
                        .fetch_all(&mut *src)
                        .await
                        .map_err(storage)?
                        {
                            sqlx::query("INSERT INTO records VALUES(?,?,?)")
                                .bind(id)
                                .bind(k)
                                .bind(d)
                                .execute(&mut g.db)
                                .await
                                .map_err(storage)?;
                        }
                        for (id, k, d) in sqlx::query_as::<_, (i64, String, String)>(
                            "SELECT member,kind,body FROM media",
                        )
                        .fetch_all(&mut *src)
                        .await
                        .map_err(storage)?
                        {
                            sqlx::query("INSERT INTO media VALUES(?,?,?)")
                                .bind(id)
                                .bind(k)
                                .bind(d)
                                .execute(&mut g.db)
                                .await
                                .map_err(storage)?;
                        }
                        let admins:i64=sqlx::query_scalar("SELECT count(*) FROM records WHERE kind='user' AND json_extract(data,'$.role')='Administrador' AND NOT coalesce(json_extract(data,'$.disabled'),0)").fetch_one(&mut g.db).await.map_err(storage)?;
                        if admins == 0 {
                            return Err("La copia necesita un administrador activo".into());
                        }
                    } else {
                        g.run("setup", v.clone()).await?;
                    }
                    save(&mut tx, b, &mut g, "create").await?;
                }
                "edit" => {
                    let active = v["active"].as_bool().ok_or("Estado inválido")?;
                    let result=sqlx::query("UPDATE pgym_branch SET name=$2, active=$3, revision=revision+1, epoch=epoch+(active<>$3)::int WHERE code=$1 AND revision=$4").bind(b).bind(label).bind(active).bind(n(v,"revision")).execute(&mut *tx).await.map_err(storage)?;
                    if result.rows_affected() != 1 {
                        return Err("La sede cambió. Actualiza el listado.".into());
                    }
                }
                _ => return Err("Acción central inválida".into()),
            }
            sqlx::query("INSERT INTO pgym_history(branch,action,label) VALUES($1,$2,$3)")
                .bind(b)
                .bind(if action == "edit" && v["active"] == false {
                    "pause"
                } else {
                    action
                })
                .bind(label)
                .execute(&mut *tx)
                .await
                .map_err(storage)?;
            tx.commit().await.map_err(storage)?;
        }
        let month = Local::now().format("%Y-%m").to_string();
        let items=sqlx::query_as::<_,(String,String,bool,i64,i64,i64,i64)>("SELECT code,name,active,revision,count(*) FILTER(WHERE kind='member'),coalesce(sum((data::json->>'amount')::bigint) FILTER(WHERE kind='payment' AND data::json->>'category'='Membresías' AND left(data::json->>'at',7)=$1),0)::bigint,coalesce(sum((data::json->>'amount')::bigint) FILTER(WHERE kind='payment' AND data::json->>'category'='Ventas' AND left(data::json->>'at',7)=$1),0)::bigint FROM pgym_branch LEFT JOIN pgym_record ON branch=code AND kind IN ('member','payment') GROUP BY code ORDER BY name").bind(&month).fetch_all(&self.pool).await.map_err(storage)?;
        Ok(
            json!({"month":month,"branches":items.into_iter().map(|(branch,label,active,revision,members,plans,sales)|json!({ "branch":branch,"label":label,"active":active,"revision":revision,"members":members,"plans":plans,"sales":sales})).collect::<Vec<_>>()}),
        )
    }
}

impl Central {
    async fn handle(&self, x: V) -> Result<V> {
        let op = need(&x, "op")?;
        let v = &x["v"];
        if op == "manage" {
            return self.manage(v, None).await;
        }
        let b = code(&x)?;
        let token = s(&x, "token");
        let guest = matches!(op, "login" | "recover" | "connect");
        if !guest
            && !self
                .sessions
                .lock()
                .await
                .get(token)
                .is_some_and(|a| a.branch == b)
        {
            return Ok(json!({"expired":true}));
        }
        if matches!(op, "setup" | "initialize" | "restore" | "backup" | "verify") {
            return Err("Las copias se administran en el servidor".into());
        }
        if op == "poll" {
            // A single read checks revocation and freshness without a branch write lock.
            let stamp = {
                let map = self.sessions.lock().await;
                map.get(token)
                    .filter(|a| a.started.elapsed().as_secs() < 43200 && a.branch == b)
                    .map(|a| (a.uid, a.epoch, a.hash.clone()))
            };
            let Some((uid, epoch, hash)) = stamp else {
                return Ok(json!({"expired":true}));
            };
            let row=sqlx::query_as::<_,(String,i64,i64)>("SELECT name,revision,barrier FROM pgym_branch JOIN pgym_record ON branch=code WHERE code=$1 AND active AND epoch=$2 AND id=$3 AND kind='user' AND data::json->>'hash'=$4 AND NOT coalesce((data::json->>'disabled')::boolean,false)").bind(b).bind(epoch).bind(uid).bind(hash).fetch_optional(&self.pool).await.map_err(storage)?;
            let Some((label, rev, barrier)) = row else {
                return Ok(json!({"expired":true}));
            };
            if n(&x, "revision") == rev || v["hold"] == true {
                return Ok(
                    json!({"unchanged":true,"label":label,"stale":n(&x,"revision")<barrier}),
                );
            }
        }
        let mut db = self.pool.begin().await.map_err(storage)?;
        let Some((label, mut rev, epoch,barrier)) = sqlx::query_as::<_, (String, i64, i64,i64)>(
            "SELECT name,revision,epoch,barrier FROM pgym_branch WHERE code=$1 AND active FOR UPDATE",
        )
        .bind(b)
        .fetch_optional(&mut *db)
        .await
        .map_err(storage)?
        else {
            return if guest {
                Err("Sede inexistente o pausada".into())
            } else {
                Ok(json!({"expired":true}))
            };
        };
        if op == "connect" {
            return Ok(json!({"label":label,"setup":false}));
        }
        let cache = {
            let mut caches = self.cache.lock().await;
            if caches.len() >= 6 && !caches.contains_key(b) {
                if let Some(id) = caches
                    .iter()
                    .find(|(_, state)| Arc::strong_count(state) == 1)
                    .map(|(id, _)| id.clone())
                {
                    caches.remove(&id);
                }
            }
            caches.entry(b.to_string()).or_default().clone()
        };
        let mut slot = cache.lock().await;
        // Drop the projection on cancellation or failed commit. Never publish uncommitted state.
        let mut g = match slot.take() {
            Some((r, g)) if r == rev => g,
            _ => load(&mut db, b).await?,
        };
        g.user = 0;
        g.pending_gate = None;
        if !guest {
            let mut sessions = self.sessions.lock().await;
            let Some(a) = sessions.get_mut(token) else {
                return Ok(json!({"expired":true}));
            };
            if a.epoch != epoch
                || a.started.elapsed().as_secs() >= 43200
                || a.branch != b
                || credential(&mut g, a.uid).await? != a.hash
            {
                sessions.remove(token);
                return Ok(json!({"expired":true}));
            }
            if op == "poll" && (v["hold"] == true || n(&x, "revision") == rev) {
                *slot = Some((rev, g));
                return Ok(
                    json!({"unchanged":true,"label":label,"stale":n(&x,"revision")<barrier}),
                );
            }
            if !matches!(
                op,
                "poll" | "read" | "history" | "media" | "logout" | "access" | "chat"
            ) && (n(&x, "revision") < barrier || n(&x, "revision") > rev)
            {
                *slot = Some((rev, g));
                return Err("Otro equipo actualizó la sede. Cierra el formulario y actualiza antes de guardar.".into());
            }
            g.user = a.uid;
            g.pending_gate = a.pending.take();
        }
        let mut result = if op == "chat" {
            chat(&mut g, v).await
        } else {
            g.run(if op == "poll" { "read" } else { op }, v.clone())
                .await
        };
        // Respect the role and photo rules checked by Gym before loading any blob.
        if let Ok(value) = &mut result {
            if op == "media" {
                for (k, d) in sqlx::query_as::<_, (String, String)>(
                    "SELECT kind,body FROM pgym_media WHERE branch=$1 AND member=$2",
                )
                .bind(b)
                .bind(n(v, "id"))
                .fetch_all(&mut *db)
                .await
                .map_err(storage)?
                {
                    value[k] = d.into();
                }
            } else if op == "access"
                && value["result"].get("photo").is_some()
                && matches!(s(&value["user"], "role"), "Administrador" | "Recepción")
            {
                value["result"]["photo"] = sqlx::query_scalar::<_, String>(
                    "SELECT body FROM pgym_media WHERE branch=$1 AND member=$2 AND kind='photo'",
                )
                .bind(b)
                .bind(n(&value["result"], "member"))
                .fetch_optional(&mut *db)
                .await
                .map_err(storage)?
                .into();
            }
        }
        if !matches!(op, "history" | "media") && save(&mut db, b, &mut g, op).await? {
            rev += 1;
        }
        db.commit().await.map_err(storage)?;
        let mut sessions = self.sessions.lock().await;
        let mut key = token.to_owned();
        if op == "login" && result.is_ok() && g.user > 0 {
            sessions.retain(|_, a| a.started.elapsed().as_secs() < 43200);
            key = security::token();
            let uid = g.user;
            sessions.insert(
                key.clone(),
                Session {
                    uid: g.user,
                    branch: b.to_owned(),
                    epoch,
                    started: Instant::now(),
                    pending: None,
                    hash: credential(&mut g, uid).await?,
                },
            );
        }
        if !guest || (op == "login" && result.is_ok()) {
            if g.user == 0 {
                if !guest {
                    sessions.remove(token);
                }
            } else if let Some(a) = sessions.get_mut(&key) {
                a.pending = g.pending_gate.take();
                if op == "change_password" && result.is_ok() {
                    a.hash = credential(&mut g, a.uid).await?;
                }
            }
        }
        *slot = Some((rev, g));
        let mut value = result?;
        value["label"] = label.into();
        value["revision"] = rev.into();
        if op == "login" {
            value["token"] = key.into();
        }
        Ok(value)
    }
}
async fn credential(g: &mut Gym, id: i64) -> Result<String> {
    Ok(sqlx::query_scalar("SELECT json_extract(data,'$.hash') FROM records WHERE kind='user' AND id=? AND NOT coalesce(json_extract(data,'$.disabled'),0)").bind(id).fetch_optional(&mut g.db).await.map_err(storage)?.unwrap_or_default())
}
async fn chat(g: &mut Gym, v: &V) -> Result<V> {
    let (phone, actor) = super::chat_person(g, n(v, "member"), s(v, "token")).await?;
    security::log(
        &mut g.db,
        &actor,
        "chat",
        "Preparación de carné",
        n(v, "member"),
    )
    .await?;
    Ok(json!({"phone":phone}))
}
async fn endpoint(State(c): State<Shared>, Json(x): Json<V>) -> Json<V> {
    static LIMIT: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(12);
    let Ok(permit) = LIMIT.try_acquire() else {
        return Json(json!({"error":"Servidor ocupado, inténtalo de nuevo"}));
    };
    let handle = tokio::runtime::Handle::current();
    let result = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        handle.block_on(c.handle(x))
    })
    .await
    .unwrap_or_else(|_| Err("Operación central interrumpida".into()));
    Json(match result {
        Ok(a) => a,
        Err(e) => json!({"error":e}),
    })
}
async fn central(url: &str, key: String) -> Result<Shared> {
    if key.len() < 32 {
        return Err("Define POWERGYM_CENTRAL_KEY con al menos 32 caracteres".into());
    }
    let pool = PgPool::connect(url).await.map_err(storage)?;
    sqlx::raw_sql(include_str!("central.sql"))
        .execute(&pool)
        .await
        .map_err(storage)?;
    Ok(Arc::new(Central {
        pool,
        key,
        sessions: Default::default(),
        cache: Default::default(),
    }))
}
fn router(c: Shared) -> Router {
    Router::new()
        .route("/v1/powergym", post(endpoint))
        .layer(DefaultBodyLimit::max(16 * 1024 * 1024))
        .with_state(c)
}
pub async fn start(args: Vec<String>) -> Result<()> {
    let key = std::env::var("POWERGYM_CENTRAL_KEY").map_err(err)?;
    let c = central(
        &std::env::var("POWERGYM_DATABASE_URL").map_err(err)?,
        key.clone(),
    )
    .await?;
    if args[1] == "--import-branch" {
        if args.len() != 5 {
            return Err("Indica código, nombre y ruta a la base local".into());
        }
        c.manage(
            &json!({"key":key,"action":"create","branch":args[2],"label":args[3]}),
            Some(PathBuf::from(&args[4])),
        )
        .await?;
        return Ok(());
    }
    let port = std::env::var("POWERGYM_PORT")
        .unwrap_or_else(|_| "8787".into())
        .parse::<u16>()
        .map_err(err)?;
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
        .await
        .map_err(err)?;
    axum::serve(listener, router(c)).await.map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test(flavor = "multi_thread", worker_threads = 3)]
    #[ignore = "requires an isolated POWERGYM_TEST_URL database"]
    async fn two_desktops() {
        let url = std::env::var("POWERGYM_TEST_URL").unwrap();
        let key = security::token();
        let c = central(&url, key.clone()).await.unwrap();
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let server = format!("http://{}", l.local_addr().unwrap());
        let app = router(c.clone());
        let task = tokio::spawn(async move { axum::serve(l, app).await.unwrap() });
        let mut a = Gym::open(None).await.unwrap();
        let mut b = Gym::open(None).await.unwrap();
        let password = security::token();
        let north = security::token().to_lowercase()[..12].to_string();
        let south = format!("s-{north}");
        for id in [&north, &south] {
            let v = json!({"url":server,"branch":id,"label":id,"key":key,"action":"create","capacity":100,"name":"Admin","password":password});
            a.route("manage", v.clone()).await.unwrap();
            assert!(a.route("manage", v).await.is_err());
        }
        let connect = json!({"url":server,"branch":north});
        let login = json!({"name":"Admin","password":password});
        for client in [&mut a, &mut b] {
            client.route("connect", connect.clone()).await.unwrap();
            assert!(client
                .route("login", json!({"name":"Admin","password":"wrong"}))
                .await
                .is_err());
            let res = client.route("login", login.clone()).await.unwrap();
            assert!(res["token"].is_null());
            assert!(res["user"]["id"].is_number());
        }
        a.route("poll", json!({})).await.unwrap();
        let (one, two) = tokio::join!(
            a.route("open", json!({"opening":0})),
            b.route("open", json!({"opening":0}))
        );
        assert_ne!(one.is_ok(), two.is_ok());
        a.route("read", json!({})).await.unwrap();
        a.route(
            "member",
            json!({"name":"Ana","doc":"13579","photo":"data:image/png;base64,YQ=="}),
        )
        .await
        .unwrap();
        c.cache.lock().await.clear();
        let held = b.route("poll", json!({"hold":true})).await.unwrap();
        assert_eq!(held["stale"], true);
        assert!(b
            .route("member", json!({"name":"No guardar","doc":"912"}))
            .await
            .is_err());
        let snap = b.route("poll", json!({})).await.unwrap();
        assert_eq!(snap["data"]["member"][0]["name"], "Ana");
        let media = b
            .route("media", json!({"id":snap["data"]["member"][0]["id"]}))
            .await
            .unwrap();
        assert_eq!(media["photo"], "data:image/png;base64,YQ==");
        let history = b
            .route("history", json!({"kind":"audit","offset":0,"limit":2}))
            .await
            .unwrap();
        assert_eq!(history["items"].as_array().unwrap().len(), 2);
        assert_eq!(snap["data"]["shift"].as_array().unwrap().len(), 1);
        assert_eq!(b.route("poll", json!({})).await.unwrap()["unchanged"], true);
        assert!(b.route("local", json!({})).await.is_err());
        b.route("logout", json!({})).await.unwrap();
        b.route("connect", json!({"url":server,"branch":south}))
            .await
            .unwrap();
        let snap = b.route("login", login).await.unwrap();
        assert!(snap["data"]["member"].is_null());
        let list = c
            .manage(&json!({"key":key,"action":"list"}), None)
            .await
            .unwrap();
        let row = list["branches"]
            .as_array()
            .unwrap()
            .iter()
            .find(|v| v["branch"] == north)
            .unwrap();
        assert_eq!(row["members"], 1);
        c.manage(&json!({"key":key,"action":"edit","branch":north,"label":"Norte","active":false,"revision":row["revision"]}),None).await.unwrap();
        assert_eq!(a.route("poll", json!({})).await.unwrap()["setup"], false);
        assert!(a.route("connect", connect).await.is_err());
        task.abort();
    }
}
