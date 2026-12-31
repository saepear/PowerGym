#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod backups;
mod central;
mod commerce;
mod communications;
mod distribution;
mod gate;
#[cfg(test)]
mod gate_tests;
mod history;
mod license;
mod loyalty;
mod network;
#[cfg(test)]
mod scale_tests;
mod security;
mod sports;
#[cfg(test)]
mod sports_tests;
use argon2::{
    password_hash::{
        rand_core::{OsRng, RngCore},
        SaltString,
    },
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
};
use chrono::{Days, Local, NaiveDate};
use serde_json::{json, Value as V};
use sqlx::{sqlite::SqliteConnectOptions, Connection, SqliteConnection};
use std::path::PathBuf;
use tauri::Manager;
use tokio::sync::Mutex;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn s<'a>(v: &'a V, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("").trim()
}
fn n(v: &V, k: &str) -> i64 {
    v[k].as_i64().unwrap_or(0)
}
fn need<'a>(v: &'a V, k: &str) -> Result<&'a str> {
    let a = s(v, k);
    if a.is_empty() {
        Err(format!("Falta completar el campo {k}"))
    } else {
        Ok(a)
    }
}
fn num(v: &V, k: &str, min: i64, max: i64) -> Result<i64> {
    v[k].as_i64()
        .filter(|i| (*i >= min) && (*i <= max))
        .ok_or(format!("Valor inválido en {k}"))
}
fn day(d: &str) -> Result<NaiveDate> {
    d.parse().map_err(err)
}
fn rows<'a>(r: &'a [V], kind: &'a str) -> impl Iterator<Item = &'a V> {
    r.iter().filter(move |a| a["kind"] == kind)
}
fn find<'a>(r: &'a [V], kind: &str, id: i64) -> Result<&'a V> {
    r.iter()
        .find(|a| a["kind"] == kind && n(a, "id") == id)
        .ok_or("Registro no encontrado".into())
}
fn valid(a: &V, t: &str) -> bool {
    s(a, "start") <= t
        && s(a, "end") >= t
        && s(a, "cancel").is_empty()
        && s(a, "freeze").is_empty()
        && (n(a, "limit") == 0 || n(a, "used") < n(a, "limit"))
}
fn subscription_belongs(a: &V, id: i64) -> bool {
    n(a, "member") == id
        || a["members"]
            .as_array()
            .is_some_and(|members| members.iter().any(|member| member.as_i64() == Some(id)))
}
// One observation per contract, including a family contract only once.
fn renewals(records: &[V], today: NaiveDate) -> V {
    let mut grouped = std::collections::HashMap::<i64, Vec<(NaiveDate, NaiveDate, bool)>>::new();
    for sub in
        rows(records, "sub").filter(|x| s(x, "cancel").is_empty() && s(x, "freeze").is_empty())
    {
        if let (Ok(start), Ok(end)) = (day(s(sub, "start")), day(s(sub, "end"))) {
            grouped.entry(n(sub, "member")).or_default().push((
                start,
                end,
                n(sub, "limit") == 0 || n(sub, "used") < n(sub, "limit"),
            ));
        }
    }
    let (mut observed, mut renewed, mut upcoming, mut scheduled) = (0i64, 0i64, 0i64, 0i64);
    for plans in grouped.values_mut() {
        plans.sort_unstable();
        for (idx, &(start, end, available)) in plans.iter().enumerate() {
            let days = (end - today).num_days();
            let next = plans
                .get(idx + 1)
                .is_some_and(|(date, _, _)| (*date - end).num_days() <= 7);
            if (-97..=-8).contains(&days) {
                observed += 1;
                if next {
                    renewed += 1;
                }
            } else if (0..30).contains(&days) && start <= today && available {
                upcoming += 1;
                if next {
                    scheduled += 1;
                }
            }
        }
    }
    let estimate = (observed >= 10)
        .then(|| scheduled + ((upcoming - scheduled) * renewed + observed / 2) / observed);
    json!({"observed":observed,"renewed":renewed,"upcoming":upcoming,"scheduled":scheduled,"estimate":estimate})
}
fn cash(r: &[V], shift: i64) -> i64 {
    rows(r, "payment")
        .filter(|a| n(a, "shift") == shift && a["method"] == "Efectivo")
        .map(|a| n(a, "amount"))
        .sum()
}
struct Gym {
    remote: Option<network::Remote>,
    db: SqliteConnection,
    user: i64,
    dir: Option<PathBuf>,
    backup_warning: String,
    pending_gate: Option<gate::Pending>,
}
impl Gym {
    async fn open(dir: Option<PathBuf>) -> Result<Self> {
        let mut opt = SqliteConnectOptions::new().in_memory(true);
        if let Some(p) = &dir {
            std::fs::create_dir_all(p).map_err(err)?;
            opt = SqliteConnectOptions::new()
                .filename(p.join("powergym.sqlite"))
                .create_if_missing(true);
        }
        let mut db = SqliteConnection::connect_with(&opt).await.map_err(err)?;
        sqlx::raw_sql("CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,data TEXT NOT NULL CHECK(json_valid(data)));
CREATE INDEX IF NOT EXISTS operational ON records(id) WHERE kind NOT IN ('access','audit');
CREATE INDEX IF NOT EXISTS by_kind ON records(kind,id);
CREATE INDEX IF NOT EXISTS history_time ON records(kind,json_extract(data,'$.at'),id);
CREATE INDEX IF NOT EXISTS attendance_hour ON records(substr(json_extract(data,'$.at'),1,13),json_extract(data,'$.member')) WHERE kind='access' AND json_extract(data,'$.status')='Entrada';
CREATE INDEX IF NOT EXISTS member_access ON records(json_extract(data,'$.member'),id) WHERE kind='access';
CREATE INDEX IF NOT EXISTS member_events ON records(json_extract(data,'$.member'),json_extract(data,'$.status'),id) WHERE kind='access';
CREATE TABLE IF NOT EXISTS failures(account INTEGER,stamp INTEGER);
CREATE TABLE IF NOT EXISTS installation(origin TEXT NOT NULL);
INSERT INTO installation SELECT hex(randomblob(16)) WHERE NOT EXISTS(SELECT 1 FROM installation);
CREATE TABLE IF NOT EXISTS media(member INTEGER,kind TEXT,body TEXT,PRIMARY KEY(member,kind)); CREATE UNIQUE INDEX IF NOT EXISTS usernames ON records(lower(json_extract(data,'$.name'))) WHERE kind='user';
CREATE UNIQUE INDEX IF NOT EXISTS docs ON records(json_extract(data,'$.doc')) WHERE kind='member';
CREATE TRIGGER IF NOT EXISTS immutable_points BEFORE UPDATE ON records WHEN old.kind IN ('points','referral') BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
CREATE TRIGGER IF NOT EXISTS immutable BEFORE UPDATE ON records WHEN old.kind in ('audit','payment','access','stock') BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
CREATE TRIGGER IF NOT EXISTS retain BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;").execute(&mut db).await.map_err(err)?;
        Ok(Self {
            remote: None,
            db,
            user: 0,
            dir,
            backup_warning: String::new(),
            pending_gate: None,
        })
    }
    async fn run(&mut self, op: &str, v: V) -> Result<V> {
        if matches!(op, "login" | "logout" | "restore" | "gate_settings")
            || self
                .pending_gate
                .as_ref()
                .is_some_and(|p| p.issued.elapsed().as_secs() >= 10)
        {
            self.pending_gate = None;
        }
        let result = self.operation(op, v).await;
        if let Err(message) = &result {
            if op == "backup" {
                self.backup_warning = message.clone();
            }
            if self.user != 0
                && (matches!(
                    op,
                    "restore"
                        | "verify"
                        | "backup"
                        | "change_password"
                        | "new_code"
                        | "reset_password"
                        | "permissions"
                ) || message == "Operación no permitida")
            {
                let actor: String = sqlx::query_scalar(
                    "SELECT json_extract(data,'$.name') FROM records WHERE id=? AND kind='user'",
                )
                .bind(self.user)
                .fetch_one(&mut self.db)
                .await
                .map_err(err)?;
                security::log(
                    &mut self.db,
                    &actor,
                    "denied",
                    "Operación rechazada",
                    self.user,
                )
                .await?;
            }
        }
        result
    }
    async fn operation(&mut self, op: &str, v: V) -> Result<V> {
        let mut tx = self.db.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
        if op == "read" && self.user == 0 {
            let registered: bool =
                sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM records WHERE kind='user')")
                    .fetch_one(&mut *tx)
                    .await
                    .map_err(err)?;
            if registered {
                return Ok(json!({"setup":false}));
            }
        }
        if op == "history" {
            return history::page(&mut tx, self.user, &v).await;
        }
        if op == "media" {
            let role:Option<String>=sqlx::query_scalar("SELECT json_extract(data,'$.role') FROM records WHERE id=? AND kind='user' AND coalesce(json_extract(data,'$.disabled'),0)=0").bind(self.user).fetch_optional(&mut *tx).await.map_err(err)?;
            if !matches!(role.as_deref(), Some("Administrador" | "Recepción")) {
                return Err("Acceso restringido".into());
            }
            let files: Vec<(String, String)> =
                sqlx::query_as("SELECT kind,body FROM media WHERE member=?")
                    .bind(n(&v, "id"))
                    .fetch_all(&mut *tx)
                    .await
                    .map_err(err)?;
            let mut out = json!({});
            for (k, b) in files {
                out[k] = b.into()
            }
            return Ok(out);
        }
        let mut r: Vec<V> = sqlx::query_scalar::<_, String>(
            // Gate and reminders need the last entry and exit even across midnight.
            "WITH selected(id) AS (
              SELECT id FROM records INDEXED BY operational WHERE kind NOT IN ('access','audit')
              UNION SELECT id FROM (SELECT id FROM records WHERE kind='access' ORDER BY id DESC LIMIT 10)
              UNION SELECT (SELECT max(id) FROM records WHERE kind='access' AND json_extract(data,'$.member')=+m.id AND json_extract(data,'$.status')='Entrada') FROM records m WHERE m.kind='member'
              UNION SELECT (SELECT max(id) FROM records WHERE kind='access' AND json_extract(data,'$.member')=+m.id AND json_extract(data,'$.status')='Salida') FROM records m WHERE m.kind='member')
            SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE id IN selected ORDER BY id DESC",
        )
        .fetch_all(&mut *tx)
        .await
        .map_err(err)?
        .iter()
        .map(|x| serde_json::from_str(x).map_err(err))
        .collect::<Result<_>>()?;
        let setup = rows(&r, "user").next().is_none();
        if setup && r.is_empty() && op == "initialize" {
            let now = Local::now().timestamp();
            let attempts: i64 = sqlx::query_scalar("SELECT count(*) FROM failures WHERE stamp>?")
                .bind(now - 60)
                .fetch_one(&mut *tx)
                .await
                .map_err(err)?;
            if attempts >= 5 {
                return Err("Demasiados intentos. Espera un minuto".into());
            }
            sqlx::query("INSERT INTO failures VALUES(0,?)")
                .bind(now)
                .execute(&mut *tx)
                .await
                .map_err(err)?;
            tx.commit().await.map_err(err)?;
            let mut tx = self.db.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
            let count: i64 = sqlx::query_scalar("SELECT count(*) FROM records")
                .fetch_one(&mut *tx)
                .await
                .map_err(err)?;
            if count != 0 {
                return Err("La base ya tiene datos".into());
            }
            backups::initialize(&mut tx, &self.dir, &v).await?;
            tx.commit().await.map_err(err)?;
            return Ok(json!({"setup":false,"restored":true}));
        }
        if setup && op != "setup" {
            return Ok(
                json!({"setup":true,"archives":if r.is_empty(){backups::summary(&self.dir,"")["files"].clone()}else{V::Null}}),
            );
        }
        let mut uid = self.user;
        let now = Local::now();
        let today = now.date_naive();
        let t = today.to_string();
        let at = now.format("%Y-%m-%d %H:%M:%S").to_string();
        let mut result = V::Null;
        let mut changes: Vec<(&str, V)> = vec![];
        let mut title = String::new();
        if op == "login" || op == "recover" {
            uid = match security::authenticate(&mut tx, &r, &v, op == "recover").await {
                Ok(id) => id,
                Err(message) => {
                    tx.commit().await.map_err(err)?;
                    return Err(message);
                }
            };
            title = "Inicio de sesión".into();
        }
        if uid == 0 && !(setup && op == "setup") {
            return Ok(json!({"setup":setup}));
        }
        let me = find(&r, "user", uid).cloned().unwrap_or(V::Null);
        if me["disabled"] == true || (!setup && me.is_null()) {
            self.user = 0;
            return Ok(json!({"setup":false}));
        }
        let role = s(&me, "role");
        let admin = role == "Administrador" || setup;
        let desk = admin || role == "Recepción";
        let sport = admin || role == "Entrenador";
        let id = n(&v, "id");
        let mid = n(&v, "member");
        let gate_cfg = gate::config(&r);
        if matches!(op, "login" | "read" | "access") {
            gate::sweep(&mut tx, &mut r, now.naive_local(), &gate_cfg).await?;
        }
        commerce::prepare(&mut r, &t);
        let shift = rows(&r, "shift").find(|x| x["closed"].is_null());
        let name = s(&v, "name");
        let mut entry = json!({"name":name});
        let payment = |amount: i64, category: &str, label: &str| -> Result<V> {
            let sh = shift.ok_or("Abre un turno en Caja antes de cobrar")?;
            let method = if matches!(op, "reverse" | "refund") {
                need(find(&r, "payment", id)?, "method")?
            } else {
                need(&v, "method")?
            };
            if !["Efectivo", "Tarjeta", "Transferencia"].contains(&method) {
                return Err("Método inválido".into());
            }
            Ok(
                json!({"name":label,"amount":amount,"method":method,"category":category,"shift":sh["id"],"member":mid,"operator":me["name"]}),
            )
        };
        if security::blocked(&me, op) {
            return Err("Operación no permitida".into());
        }
        match op {
            "read" | "login" => {}
            "logout" => {
                if role == "Quiosco" {
                    security::confirm(&me, &v)?;
                }
                security::log(&mut tx, s(&me, "name"), "logout", "Cierre de sesión", uid).await?;
                tx.commit().await.map_err(err)?;
                self.user = 0;
                return Ok(json!({"setup":false}));
            }
            "backup" if admin => {}
            "restore" | "verify" if admin => {
                result = backups::manage(&mut tx, &self.dir, &me, &v, op == "restore").await?;
                let event = if op == "restore" {
                    "Restauración"
                } else {
                    "Copia verificada"
                };
                security::log(
                    &mut tx,
                    s(&me, "name"),
                    op,
                    &format!("{} · {} {}", event, s(&v, "file"), s(&result, "previous")),
                    uid,
                )
                .await?;
                tx.commit().await.map_err(err)?;
                if op == "restore" {
                    self.user = 0;
                    return Ok(json!({"setup":false,"restored":true}));
                }
                return Ok(json!({"verification":result}));
            }
            "permissions" if admin && id != uid => {
                let mut account = find(&r, "user", id)?.clone();
                security::permissions(&mut account, &v)?;
                title = format!("Permisos · {}", s(&account, "name"));
                changes.push(("user", account));
            }
            "new_code" if role != "Quiosco" => {
                security::confirm(&me, &v)?;
                let mut account = me.clone();
                let token = security::token();
                account["recovery"] = security::hash(&token)?.into();
                result = token.into();
                title = "Código de recuperación generado".into();
                changes.push(("user", account));
            }
            "change_password" | "recover" | "reset_password"
                if op != "reset_password" || (admin && uid != id) =>
            {
                let mut account = if op == "reset_password" {
                    find(&r, "user", id)?.clone()
                } else {
                    me.clone()
                };
                if op != "recover" {
                    security::confirm(&me, &v)?;
                }
                security::replace(&mut account, &v)?;
                let action = match op {
                    "recover" => "Recuperación",
                    "reset_password" => "Restablecimiento administrativo",
                    _ => "Cambio de contraseña",
                };
                title = format!("{action} · {}", s(&account, "name"));
                changes.push(("user", account));
            }
            "setup" | "user" if admin && (op != "setup" || setup) => {
                need(&v, "name")?;
                let pass = need(&v, "password")?;
                if pass.chars().count() < 10 {
                    return Err("Usa al menos 10 caracteres".into());
                }
                let role = if setup {
                    "Administrador"
                } else {
                    need(&v, "role")?
                };
                if !["Administrador", "Recepción", "Entrenador", "Quiosco"].contains(&role) {
                    return Err("Rol inválido".into());
                }
                if rows(&r, "user").any(|u| s(u, "name").to_lowercase() == name.to_lowercase()) {
                    return Err("Usuario ya registrado".into());
                }
                let hash = security::hash(pass)?;
                let mut account = json!({"name":name,"hash":hash,"role":role,"physical":setup||(role=="Administrador"&&v["physical"]==true)});
                if role == "Entrenador" {
                    sports::link(&r, &mut account, &v)?;
                }
                changes.push(("user", account));
                if setup {
                    changes.push((
                        "settings",
                        json!({"name":"PowerGym","capacity":num(&v,"capacity",1,100000)?,"renew_days":7,"idle_days":14}),
                    ));
                }
                title = format!("Alta de usuario · {name}");
            }
            "link" if admin => {
                let mut account = find(&r, "user", id)?.clone();
                if account["role"] != "Entrenador" {
                    return Err("Selecciona una cuenta de entrenador".into());
                }
                sports::link(&r, &mut account, &v)?;
                title = format!(
                    "Vínculo deportivo · {} · ficha #{}",
                    s(&account, "name"),
                    n(&account, "trainer")
                );
                changes.push(("user", account));
            }
            "toggle" if admin && id != uid => {
                let mut u = find(&r, "user", id)?.clone();
                u["disabled"] = json!(u["disabled"] != true);
                title = format!("Cambio de acceso · {}", s(&u, "name"));
                changes.push(("user", u));
            }
            "contact" | "comm_rule" | "message"
                if admin || (op == "contact" && desk && !security::blocked(&me, "member")) =>
            {
                if op == "message" {
                    communications::sync(&mut tx, &mut r, &at).await?;
                }
                let (kind, value, label) =
                    communications::edit(&r, op, &v, &at, s(&me, "name"), self.dir.is_some())?;
                changes.push((kind, value));
                title = label;
            }
            "program" | "reward" if admin => {
                title = loyalty::manage(&r, op, &v, today, &mut changes)?;
            }
            "redeem" | "refer" if desk => {
                title = loyalty::manage(&r, op, &v, today, &mut changes)?;
            }
            "gate_settings" if admin => {
                let mut current = rows(&r, "settings")
                    .next()
                    .ok_or("Falta la configuración")?
                    .clone();
                current["gate"] = gate::validate(&v)?;
                changes.push(("settings", current));
                title = "Control de acceso actualizado".into();
            }
            "settings" if admin => {
                entry["gate"] = gate_cfg.clone();
                let original = rows(&r, "settings")
                    .next()
                    .ok_or("Falta la configuración")?;
                for (field, default) in [("renew_days", 7), ("idle_days", 14)] {
                    entry[field] = if v.get(field).is_some() {
                        num(&v, field, 1, 365)?
                    } else {
                        original[field].as_i64().unwrap_or(default)
                    }
                    .into();
                }
                entry["capacity"] = num(&v, "capacity", 1, 100000)?.into();
                entry["name"] = "PowerGym".into();
                entry["id"] = original["id"].clone();
                changes.push(("settings", entry));
                title = "Configuración actualizada".into()
            }
            "issue_qr" | "revoke_qr" if desk => {
                let mut member = find(&r, "member", mid)?.clone();
                let existing = !s(&member, "qr").is_empty();
                if op == "issue_qr" {
                    let mut bytes = [0u8; 16];
                    OsRng.try_fill_bytes(&mut bytes).map_err(err)?;
                    let token = format!("PG{:032X}", u128::from_be_bytes(bytes));
                    if rows(&r, "member")
                        .any(|m| ["doc", "code", "qr"].iter().any(|k| s(m, k) == token))
                    {
                        return Err("Vuelve a generar el código".into());
                    }
                    member["qr"] = token.into();
                    title = if existing {
                        "Reemplazo de QR"
                    } else {
                        "Emisión de QR"
                    }
                    .into();
                } else {
                    if !existing {
                        return Err("El miembro no tiene un QR vigente".into());
                    }
                    member["qr"] = V::Null;
                    title = "Revocación de QR".into();
                }
                title += &format!(" · {}", s(&member, "name"));
                changes.push(("member", member));
            }
            "member" | "trainer" | "plan" | "product" | "supplier" | "machine" | "promo"
                if admin || (desk && op == "member") =>
            {
                need(&v, "name")?;
                if id > 0 {
                    entry = find(&r, op, id)?.clone();
                    if op == "promo" && n(&entry, "member") > 0 {
                        return Err("El cupón de canje no es editable".into());
                    }
                    entry["name"] = name.into();
                }
                let fields = match op {
                    "member" => {
                        let doc = need(&v, "doc")?;
                        for value in [doc, s(&v, "code")] {
                            if value.len() == 34
                                && value.starts_with("PG")
                                && value[2..].bytes().all(|b| b.is_ascii_hexdigit())
                            {
                                return Err(
                                    "Ese formato está reservado para los carnés de PowerGym".into(),
                                );
                            }
                        }
                        if rows(&r, "member").any(|m| {
                            n(m, "id") != id
                                && [doc, s(&v, "code")].iter().any(|x| {
                                    !x.is_empty() && (*x == s(m, "doc") || *x == s(m, "code"))
                                })
                        }) {
                            return Err("Documento o código ya registrado".into());
                        }
                        if n(&v, "trainer") != 0 {
                            find(&r, "trainer", n(&v, "trainer"))?;
                        }
                        "doc phone email emergency notes trainer code"
                    }
                    "plan" => {
                        num(&v, "price", 0, 1000000000)?;
                        num(&v, "days", 1, 3650)?;
                        num(&v, "limit", 0, 100000)?;
                        let family_limit = v["family_limit"].as_i64().unwrap_or(1);
                        if !(1..=12).contains(&family_limit) {
                            return Err("Integrantes familiares inválidos".into());
                        }
                        "price days limit family_limit benefits"
                    }
                    "promo" => {
                        let code = need(&v, "code")?.to_ascii_uppercase();
                        if rows(&r, "promo")
                            .any(|x| n(x, "id") != id && s(x, "code").eq_ignore_ascii_case(&code))
                        {
                            return Err("El código promocional ya existe".into());
                        }
                        let kind = need(&v, "kind")?;
                        if !["Porcentaje", "Fijo"].contains(&kind) {
                            return Err("Tipo de promoción inválido".into());
                        }
                        let value = num(
                            &v,
                            "value",
                            1,
                            if kind == "Porcentaje" {
                                100
                            } else {
                                1000000000
                            },
                        )?;
                        if let Some(expires) = v["expires"].as_str() {
                            if !expires.is_empty() {
                                day(expires)?;
                            }
                        }
                        entry["code"] = code.into();
                        entry["discount_kind"] = kind.into();
                        entry["discount_value"] = value.into();
                        entry["uses"] = entry["uses"].as_i64().unwrap_or(0).into();
                        "code expires max"
                    }
                    "supplier" => {
                        if rows(&r, "supplier").any(|a| {
                            n(a, "id") != id && s(a, "name").to_lowercase() == name.to_lowercase()
                        }) {
                            return Err("Proveedor ya registrado".into());
                        }
                        "phone email notes"
                    }
                    "trainer" => "phone hours specialty",
                    "machine" => "location acquired cost state next",
                    _ => {
                        num(&v, "price", 1, 1000000000)?;
                        if id == 0 {
                            entry["qty"] = 0.into()
                        };
                        if !v["cost"].is_null() {
                            num(&v, "cost", 0, 1000000000)?;
                        }
                        if !v["min"].is_null() {
                            num(&v, "min", 0, 100000000)?;
                        }
                        if !s(&v, "expires").is_empty() {
                            day(s(&v, "expires"))?;
                        }
                        entry["supplier"] = if n(&v, "supplier_id") > 0 {
                            find(&r, "supplier", n(&v, "supplier_id"))?["name"].clone()
                        } else if v["supplier_id"].is_null() {
                            v["supplier"].clone()
                        } else {
                            V::Null
                        };
                        "price cost supplier_id min expires"
                    }
                };
                for k in fields.split_whitespace() {
                    entry[k] = v[k].clone();
                }
                title = format!(
                    "{} · {name}",
                    match op {
                        "member" => "Miembro",
                        "trainer" => "Entrenador",
                        "machine" => "Equipo",
                        "plan" => "Plan",
                        "product" => "Producto",
                        "supplier" => "Proveedor",
                        "promo" => "Promoción",
                        _ => "Clase",
                    }
                );
                changes.push((op, entry));
            }
            "subscribe" if desk => {
                let m = find(&r, "member", mid)?;
                let p = find(&r, "plan", n(&v, "plan"))?;
                let mut start = today;
                for a in rows(&r, "sub")
                    .filter(|a| subscription_belongs(a, mid) && s(a, "cancel").is_empty())
                {
                    if !s(a, "freeze").is_empty() {
                        return Err("Reactiva primero la membresía congelada".into());
                    }
                    if (n(a, "limit") == 0 || n(a, "used") < n(a, "limit"))
                        && day(s(a, "end"))? >= start
                    {
                        start = day(s(a, "end"))?.succ_opt().ok_or("Fecha inválida")?;
                    }
                }
                let mut end = start + Days::new((n(p, "days") - 1) as u64);
                let mut discount = num(&v, "discount", 0, n(p, "price"))?;
                let mut promo: Option<V> = None;
                if !s(&v, "promo").is_empty() {
                    let code = s(&v, "promo");
                    let mut found = rows(&r, "promo")
                        .find(|x| s(x, "code").eq_ignore_ascii_case(code))
                        .cloned()
                        .ok_or("Código promocional no encontrado")?;
                    if (!s(&found, "expires").is_empty() && s(&found, "expires") < t.as_str())
                        || (n(&found, "max") > 0 && n(&found, "uses") >= n(&found, "max"))
                    {
                        return Err("La promoción ya no está disponible".into());
                    }
                    if n(&found, "member") > 0 && found["member"] != mid {
                        return Err("El cupón pertenece a otro miembro".into());
                    }
                    end = end + Days::new(n(&found, "extra") as u64);
                    let promo_discount = if s(&found, "discount_kind") == "Porcentaje" {
                        n(p, "price") * n(&found, "discount_value") / 100
                    } else {
                        n(&found, "discount_value")
                    };
                    discount = (discount + promo_discount).min(n(p, "price"));
                    found["uses"] = (n(&found, "uses") + 1).into();
                    promo = Some(found);
                }
                let price = n(p, "price") - discount;
                let paid = num(&v, "paid", 0, price)?;
                let mut family_members = vec![mid];
                if n(p, "family_limit") <= 1 && !s(&v, "family_members").is_empty() {
                    return Err("El plan seleccionado no es familiar".into());
                }
                if n(p, "family_limit") > 1 && !s(&v, "family_members").is_empty() {
                    for doc in s(&v, "family_members")
                        .split(',')
                        .map(str::trim)
                        .filter(|x| !x.is_empty())
                    {
                        let member = rows(&r, "member")
                            .find(|x| s(x, "doc").eq_ignore_ascii_case(doc))
                            .ok_or(format!("Familiar no encontrado: {doc}"))?;
                        let family_id = n(member, "id");
                        if family_members.contains(&family_id) {
                            return Err("Cada integrante debe aparecer una sola vez".into());
                        }
                        if rows(&r, "sub").any(|a| {
                            subscription_belongs(a, family_id)
                                && s(a, "cancel").is_empty()
                                && (!s(a, "freeze").is_empty()
                                    || ((n(a, "limit") == 0 || n(a, "used") < n(a, "limit"))
                                        && s(a, "end") >= start.to_string().as_str()
                                        && s(a, "start") <= end.to_string().as_str()))
                        }) {
                            return Err(format!(
                                "{} ya tiene una membresía en ese período o una congelada",
                                s(member, "name")
                            ));
                        }
                        family_members.push(family_id);
                    }
                }
                if family_members.len() > n(p, "family_limit").max(1) as usize {
                    return Err("El plan no admite tantos integrantes".into());
                }
                changes.push(("sub",json!({"member":mid,"members":family_members,"name":p["name"],"plan":p["id"],"price":price,"discount":discount,"promo":s(&v,"promo"),"paid":paid,"limit":p["limit"],"used":0,"start":start.to_string(),"end":end.to_string()})));
                if let Some(found) = promo {
                    changes.push(("promo", found));
                }
                if paid > 0 {
                    changes.push(("payment", payment(paid, "Membresías", s(p, "name"))?))
                }
                title = format!("Membresía · {}", s(m, "name"));
            }
            "pay" | "cancel" | "freeze" if desk => {
                let mut a = find(&r, "sub", id)?.clone();
                if n(&a, "member") != mid || !s(&a, "cancel").is_empty() {
                    return Err("Membresía inválida".into());
                }
                match op {
                    "pay" => {
                        let amount = num(&v, "amount", 1, n(&a, "price") - n(&a, "paid"))?;
                        a["paid"] = (n(&a, "paid") + amount).into();
                        let mut pay = payment(amount, "Membresías", s(&a, "name"))?;
                        pay["subscription"] = id.into();
                        changes.push(("payment", pay));
                        title = "Abono".into()
                    }
                    "cancel" => {
                        a["cancel"] = need(&v, "reason")?.into();
                        title = format!("Cancelación · {}", s(&v, "reason"))
                    }
                    _ => {
                        if rows(&r, "sub").any(|b| {
                            (subscription_belongs(b, mid)
                                || a["members"].as_array().is_some_and(|ids| {
                                    ids.iter().any(|id| {
                                        id.as_i64().is_some_and(|i| subscription_belongs(b, i))
                                    })
                                }))
                                && s(b, "cancel").is_empty()
                                && s(b, "start") > s(&a, "end")
                        }) {
                            return Err("Hay una renovación posterior".into());
                        }
                        if s(&a, "freeze").is_empty() {
                            if !valid(&a, &t) {
                                return Err("Se requiere una membresía activa".into());
                            }
                            a["freeze"] = json!(t);
                            title = "Congelación".into()
                        } else {
                            let extra = today - day(s(&a, "freeze"))?;
                            a["end"] = (day(s(&a, "end"))? + extra).to_string().into();
                            a["freeze"] = V::Null;
                            title = "Reactivación".into()
                        }
                    }
                }
                title += &format!(" · {}", s(find(&r, "member", mid)?, "name"));
                changes.insert(0, ("sub", a));
            }
            "access" if desk || role == "Quiosco" => {
                result = gate::handle(
                    &r,
                    &v,
                    now.naive_local(),
                    &gate_cfg,
                    &me,
                    &mut self.pending_gate,
                    &mut changes,
                )?;
                if !matches!(s(&result, "status"), "Ignorado" | "Confirmar") {
                    if changes.iter().any(|(kind, _)| *kind == "access") {
                        result["forgotten"] = true.into();
                    }
                    title = format!(
                        "{} · {} · {}",
                        s(&result, "status"),
                        s(&result, "name"),
                        s(&result, "source")
                    );
                    if result["forgotten"] == true {
                        title = format!("Salida olvidada · {title}")
                    }
                    changes.push(("access", result.clone()));
                    if desk && gate_cfg["photo"] == true && n(&result, "member") > 0 {
                        result["photo"] = sqlx::query_scalar::<_, String>(
                            "SELECT body FROM media WHERE member=? AND kind='photo'",
                        )
                        .bind(n(&result, "member"))
                        .fetch_optional(&mut *tx)
                        .await
                        .map_err(err)?
                        .into();
                    }
                }
                if !desk {
                    result["name"] = s(&result, "name")
                        .split_whitespace()
                        .next()
                        .unwrap_or("")
                        .into();
                    result.as_object_mut().unwrap().remove("member");
                }
            }
            "open" if desk && shift.is_none() => {
                changes.push((
                    "shift",
                    json!({"opening":num(&v,"opening",0,1000000000)?,"name":me["name"]}),
                ));
                title = "Apertura de caja".into()
            }
            "close" if desk => {
                let mut sh = shift.ok_or("Caja cerrada")?.clone();
                sh["closed"] = at.clone().into();
                sh["expected"] = (n(&sh, "opening") + cash(&r, n(&sh, "id"))).into();
                sh["actual"] = num(&v, "actual", 0, 1000000000000)?.into();
                changes.push(("shift", sh));
                title = "Cierre de caja".into()
            }
            "movement" if desk => {
                let expense = v["type"] == "Egreso";
                let amount = num(&v, "amount", 1, 1000000000)?;
                changes.push((
                    "payment",
                    payment(
                        if expense { -amount } else { amount },
                        if expense { "Gastos" } else { "Otros" },
                        need(&v, "name")?,
                    )?,
                ));
                title = format!("Movimiento · {name}")
            }
            "stock" if desk => title = commerce::stock(&r, &v, &mut changes, payment)?,
            "sale" | "refund" if desk => {
                let pay = payment(0, "Ventas", "")?;
                title = commerce::trade(&r, &v, &t, op == "refund", pay, &mut changes)?;
            }
            "reverse" if admin => {
                let source = find(&r, "payment", id)?;
                if !matches!(s(source, "category"), "Gastos" | "Otros")
                    || source["reversed"] == true
                    || !source["reversal_of"].is_null()
                {
                    return Err("Este movimiento no admite reversión".into());
                }
                let reason = need(&v, "reason")?;
                title = format!("Reversión #{id} · {reason}");
                let mut p = payment(-n(source, "amount"), s(source, "category"), &title)?;
                p["reversal_of"] = id.into();
                changes.push(("payment", p));
            }
            "session" | "class" if sport => {
                let events = sports::schedule(&r, &v, &me, op == "session")?;
                title = format!("Agenda · {name} · {} sesión(es)", events.len());
                for event in events {
                    changes.push((op, event));
                }
            }
            "cancel_event" if sport => {
                let kind = match s(&v, "event") {
                    "class" => "class",
                    "session" => "session",
                    _ => return Err("Tipo de sesión inválido".into()),
                };
                let mut event = find(&r, kind, id)?.clone();
                if !sports::coach_access(&me, n(&event, "trainer")) || event["cancelled"] == true {
                    return Err("Sesión no disponible".into());
                }
                event["cancelled"] = true.into();
                title = format!("Sesión cancelada · {}", s(&event, "name"));
                changes.push((kind, event));
                if kind == "class" {
                    for b in rows(&r, "reserve")
                        .filter(|b| n(b, "class") == id && b["cancelled"] != true)
                    {
                        let mut entry = b.clone();
                        entry["cancelled"] = true.into();
                        entry["class_cancel"] = true.into();
                        changes.push(("reserve", entry));
                    }
                }
            }
            "reserve" if sport || desk => {
                let c = find(&r, "class", n(&v, "class"))?;
                if c["cancelled"] == true {
                    return Err("Clase cancelada".into());
                }
                let m = if desk {
                    find(&r, "member", mid)?
                } else {
                    if !sports::coach_access(&me, n(c, "trainer")) {
                        return Err("Clase no asignada".into());
                    }
                    sports::pupil(&r, &me, mid)?
                };
                let reservations = rows(&r, "reserve")
                    .filter(|a| a["class"] == c["id"] && a["cancelled"] != true)
                    .collect::<Vec<_>>();
                let existing = reservations.iter().find(|a| n(a, "member") == mid);
                if v["cancel"]
                    .as_bool()
                    .is_some_and(|cancel| cancel != existing.is_some())
                {
                    return Err("La reserva cambió. Vuelve a consultar la clase".into());
                }
                if let Some(a) = existing {
                    let mut b = (*a).clone();
                    b["cancelled"] = true.into();
                    changes.push(("reserve", b));
                    title = "Reserva cancelada".into();
                    if a["waiting"] != true {
                        if let Some(next) = reservations.iter().rev().find(|x| x["waiting"] == true)
                        {
                            let mut b = (*next).clone();
                            b["waiting"] = false.into();
                            changes.push(("reserve", b));
                            title += " · Cupo reasignado por orden de espera";
                        }
                    }
                } else {
                    let waiting = reservations.iter().filter(|a| a["waiting"] != true).count()
                        >= n(c, "capacity") as usize;
                    changes.push(("reserve",json!({"class":c["id"],"member":mid,"name":c["name"],"date":c["date"],"waiting":waiting})));
                    title = if waiting {
                        "Lista de espera"
                    } else {
                        "Reserva"
                    }
                    .into();
                }
                title += &format!(" · {}", s(m, "name"));
            }
            "routine" if sport => {
                sports::pupil(&r, &me, mid)?;
                changes.push(("routine", sports::routine(&v, &me)?));
                title = "Rutina asignada".into()
            }
            "progress" if sport && me["physical"] == true => {
                sports::pupil(&r, &me, mid)?;
                changes.push(("progress", sports::measure(&v, today)?));
                title = "Medición registrada".into()
            }
            "service" if admin => {
                let mut m = find(&r, "machine", n(&v, "machine"))?.clone();
                m["next"] = v["next"].clone();
                m["state"] = v["state"].clone();
                changes.push(("service",json!({"name":m["name"],"machine":m["id"],"details":need(&v,"details")?,"cost":v["cost"]})));
                changes.push(("machine", m));
                title = "Mantenimiento".into()
            }
            _ => return Err("Operación no permitida".into()),
        }

        loyalty::accrue(&r, op, today, &mut changes);
        let mut journal = vec![];
        let mut target = 0;
        if !title.is_empty() {
            changes.push(("audit",json!({"name":title,"actor":if setup{name}else{s(&me,"name")},"op":op,"member":mid})))
        }
        for (kind, mut item) in changes {
            if kind == "points" {
                item["source"] = target.into();
                item["actor"] = me["name"].clone();
            }
            if kind == "audit" {
                item["target"] = target.into();
                item["changes"] = json!(journal);
            }
            if kind == "stock" && target > 0 && matches!(op, "sale" | "refund" | "stock") {
                item["ticket"] = target.into();
            }
            if kind == "payment" && op == "subscribe" {
                item["subscription"] = target.into()
            }
            if item["at"].is_null() {
                item["at"] = json!(at);
            }
            let key = n(&item, "id");
            let delta = if kind == "audit" {
                vec![]
            } else {
                security::diff(kind, find(&r, kind, key).unwrap_or(&V::Null), &item)
            };
            let key = if key > 0 {
                sqlx::query("UPDATE records SET data=? WHERE id=? AND kind=?")
                    .bind(item.to_string())
                    .bind(key)
                    .bind(kind)
                    .execute(&mut *tx)
                    .await
                    .map_err(err)?;
                r.retain(|a| n(a, "id") != key);
                key
            } else {
                sqlx::query("INSERT INTO records(kind,data) VALUES(?,?)")
                    .bind(kind)
                    .bind(item.to_string())
                    .execute(&mut *tx)
                    .await
                    .map_err(err)?
                    .last_insert_rowid()
            };
            if kind == "member" {
                for k in ["photo", "file"] {
                    let body = s(&v, k);
                    if body.is_empty() {
                        continue;
                    }
                    let prefix = body.split(',').next().unwrap_or("");
                    if body.len() > 2000100
                        || !(if k == "file" {
                            prefix == "data:application/pdf;base64"
                        } else {
                            matches!(
                                prefix,
                                "data:image/png;base64"
                                    | "data:image/jpeg;base64"
                                    | "data:image/webp;base64"
                            )
                        })
                    {
                        return Err("Archivo inválido".into());
                    }
                    sqlx::query("INSERT OR REPLACE INTO media VALUES(?,?,?)")
                        .bind(key)
                        .bind(k)
                        .bind(body)
                        .execute(&mut *tx)
                        .await
                        .map_err(err)?;
                }
            }
            if kind != "audit" {
                journal.push(json!({"kind":kind,"id":key,"fields":delta}));
            }
            if kind == "user" && setup {
                uid = key
            }
            if target == 0 {
                target = key
            }
            item["id"] = key.into();
            item["kind"] = kind.into();
            r.insert(0, item);
        }
        if matches!(
            op,
            "login"
                | "read"
                | "contact"
                | "comm_rule"
                | "message"
                | "member"
                | "subscribe"
                | "pay"
                | "freeze"
                | "cancel"
                | "reserve"
                | "cancel_event"
                | "access"
        ) && rows(&r, "contact").next().is_some()
        {
            communications::sync(&mut tx, &mut r, &at).await?;
        }
        let attendance = if desk {
            history::stats(&mut tx, today).await?
        } else {
            V::Null
        };
        tx.commit().await.map_err(err)?;
        if op == "recover" {
            self.user = 0;
            return Ok(json!({"setup":false,"recovered":true}));
        }
        self.user = uid;
        if op == "backup" {
            let file = self.backup(false).await?;
            self.backup_warning.clear();
            result = format!("Copia guardada · {file}").into();
            let audit:String=sqlx::query_scalar("SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE kind='audit' ORDER BY id DESC LIMIT 1").fetch_one(&mut self.db).await.map_err(err)?;
            r.insert(0, serde_json::from_str(&audit).map_err(err)?);
        }
        let mut user = find(&r, "user", uid)?.clone();
        security::public(&mut user);
        let gate = gate::config(&r);
        if user["role"] == "Quiosco" {
            let gym = rows(&r, "settings").next();
            return Ok(
                json!({"user":user,"gate":gate,"data":{"settings":[gym]},"result":result,"today":t}),
            );
        }
        commerce::prepare(&mut r, &t);
        let finance = admin.then(|| commerce::finance(&r, &t[..7]));
        let loyalty = desk.then(|| loyalty::overview(&r, today));
        let comm = admin.then(|| communications::info(&r, self.dir.is_some()));
        let forecast = admin.then(|| renewals(&r, today));
        sports::attendance(&mut r);
        sports::scope(&mut r, &mut user);
        let mut data = json!({});
        for mut a in r {
            let k = s(&a, "kind").to_owned();
            match k.as_str() {
                "audit" => continue,
                "program" | "comm_rule" => continue,
                "points" | "referral" | "reward" if !desk => continue,
                "promo" if !desk && n(&a, "member") > 0 => continue,
                "message" if !admin => continue,
                "contact" if !desk => continue,
                "user" | "machine" | "service" if !admin => continue,
                "user" => {
                    security::public(&mut a);
                }
                "progress" if user["physical"] != true => continue,
                "routine" if !sport => continue,
                "payment" | "product" | "supplier" | "shift" | "access" | "stock" if !desk => {
                    continue
                }
                "member" => {
                    if !desk {
                        a = json!({"name":a["name"],"id":a["id"],"trainer":a["trainer"],"at":a["at"]});
                    }
                }
                "sub" => {
                    a["active"] = valid(&a, &t).into();
                    if !desk {
                        for key in ["paid", "discount", "price"] {
                            a.as_object_mut().unwrap().remove(key);
                        }
                    }
                }
                _ => {}
            }
            if data[&k].is_null() {
                data[&k] = json!([])
            }
            data[&k].as_array_mut().unwrap().push(a);
        }
        let active: std::collections::HashSet<_> =
            gate::latest(data["access"].as_array().map_or(&[], |v| v.as_slice()))
                .into_iter()
                .filter(|(_, a)| a["status"] == "Entrada")
                .map(|(id, _)| id)
                .collect();
        let mut last_entries = std::collections::HashMap::new();
        if let Some(events) = data["access"].as_array_mut() {
            for a in events.iter().filter(|a| a["status"] == "Entrada") {
                last_entries
                    .entry(n(a, "member"))
                    .or_insert_with(|| a["at"].clone());
            }
            events.truncate(10);
        }
        if let Some(members) = data["member"].as_array_mut() {
            for m in members {
                if let Some(at) = last_entries.remove(&n(m, "id")) {
                    m["lastEntry"] = at;
                }
                m["inside"] = active.contains(&n(m, "id")).into();
            }
        }
        let mut response = json!({"user":user,"comm":comm,"gate":gate,"result":result,"today":t,"target":target,"forecast":forecast,"finance":finance,"backups":admin.then(||backups::summary(&self.dir,&self.backup_warning))});
        response["attendance"] = attendance;
        response["loyalty"] = loyalty.into();
        response["data"] = data;
        Ok(response)
    }
}

#[tauri::command]
async fn execute(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, Mutex<Gym>>,
    op: String,
    v: V,
) -> Result<V> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    if !license::allowed(&op)
        && window
            .state::<Mutex<license::License>>()
            .lock()
            .await
            .status()?["active"]
            != true
    {
        return Err(
            "Activa una licencia para continuar. Puedes consultar registros y hacer copias.".into(),
        );
    }
    let prepare = op == "message" && v["status"] == "Preparado";
    let result = state.lock().await.route(&op, v).await?;
    #[cfg(windows)]
    if prepare {
        use std::os::windows::process::CommandExt;
        if let Some(a) = result["data"]["message"].as_array().and_then(|items| {
            items
                .iter()
                .find(|x| x["id"] == result["target"] && x["status"] == "Preparado")
        }) {
            let mut url = tauri::Url::parse("https://wa.me").map_err(err)?;
            url.set_path(s(a, "phone"));
            url.query_pairs_mut().append_pair("text", s(a, "body"));
            std::process::Command::new("rundll32.exe")
                .creation_flags(0x08000000)
                .args(["url.dll,FileProtocolHandler", url.as_str()])
                .spawn()
                .map_err(err)?;
        }
    }
    if result["site"].is_null()
        && op == "read"
        && result["user"]["id"].is_number()
        && window
            .state::<Mutex<license::License>>()
            .lock()
            .await
            .status()?["active"]
            == true
    {
        let app = window.app_handle().clone();
        tauri::async_runtime::spawn(async move {
            if communications::dispatch(app).await.is_err() {
                eprintln!("No se pudo procesar la bandeja de comunicaciones");
            }
        });
    }
    if result["expired"] == true
        || op == "logout"
        || op == "restore"
        || op == "revoke_qr"
        || op == "issue_qr"
    {
        if let Some(chat) = window.get_webview_window("whatsapp") {
            let _ = chat.destroy();
        }
    }
    Ok(result)
}

#[tauri::command]
async fn open_chat(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, Mutex<Gym>>,
    member: i64,
    token: String,
    png: String,
) -> Result<()> {
    if window.label() != "main"
        || !png.starts_with("iVBORw0KGgo")
        || png.len() > 250000
        || !png
            .bytes()
            .all(|x| x.is_ascii_alphanumeric() || b"+/=".contains(&x))
    {
        return Err("Imagen inválida".into());
    }
    if window
        .state::<Mutex<license::License>>()
        .lock()
        .await
        .status()?["active"]
        != true
    {
        return Err("Activa una licencia para preparar carnés".into());
    }
    let mut gym = state.lock().await;
    let uid = gym.user;
    let session = gym.remote.as_ref().map(|r| r.session().to_owned());
    let remote = session.is_some();
    let (number, actor) = if remote {
        let a = gym
            .route("chat", json!({"member":member,"token":token}))
            .await?;
        (need(&a, "phone")?.to_owned(), String::new())
    } else {
        chat_person(&mut gym, member, &token).await?
    };
    let mut phone: String = number.chars().filter(char::is_ascii_digit).collect();
    if phone.len() == 10 && phone.starts_with('3') {
        phone.insert_str(0, "57")
    }
    if !(7..=15).contains(&phone.len()) {
        return Err("Revisa el teléfono del miembro".into());
    }
    if let Some(chat) = window.get_webview_window("whatsapp") {
        let _ = chat.set_focus();
        return Err("Cierra el chat anterior antes de preparar otro carné".into());
    }
    let caption = format!(
        "PowerGym · Tu carné de acceso · {}",
        &security::token()[..8]
    );
    let mut url = tauri::Url::parse("https://web.whatsapp.com/send").map_err(err)?;
    url.query_pairs_mut()
        .append_pair("phone", &phone)
        .append_pair("text", &caption);
    let script = format!(
        "({})({});",
        include_str!("whatsapp.js"),
        json!({"caption":caption,"phone":phone,"png":png})
    );
    let profile = window
        .path()
        .app_local_data_dir()
        .map_err(err)?
        .join(if remote {
            format!("Chat-{}", session.as_deref().unwrap()[..8].to_owned())
        } else {
            format!("Chat-{uid}")
        });
    std::fs::create_dir_all(&profile).map_err(err)?;
    let app = window.app_handle().clone();
    drop(gym);
    tauri::WebviewWindowBuilder::new(&app, "whatsapp", tauri::WebviewUrl::External(url))
        .title(format!(
            "PowerGym · WhatsApp +{phone} · Revisa el destinatario y la imagen antes de enviar"
        ))
        .inner_size(1100., 800.)
        .data_directory(profile)
        .on_navigation(|u| u.origin().ascii_serialization() == "https://web.whatsapp.com")
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .initialization_script(script)
        .build()
        .map_err(err)?;
    let mut gym = state.lock().await;
    if gym.user != uid || gym.remote.as_ref().map(|r| r.session()) != session.as_deref() {
        if let Some(chat) = app.get_webview_window("whatsapp") {
            let _ = chat.destroy();
        }
        return Err("La sesión ha cambiado".into());
    }
    if remote {
        return Ok(());
    }
    security::log(
        &mut gym.db,
        &actor,
        "chat",
        "Apertura de WhatsApp para preparar carné",
        member,
    )
    .await
}
async fn chat_person(gym: &mut Gym, member: i64, token: &str) -> Result<(String, String)> {
    let uid = gym.user;
    let account: String = sqlx::query_scalar("SELECT data FROM records WHERE id=? AND kind='user'")
        .bind(uid)
        .fetch_one(&mut gym.db)
        .await
        .map_err(err)?;
    let me: V = serde_json::from_str(&account).map_err(err)?;
    if !matches!(s(&me, "role"), "Administrador" | "Recepción")
        || me["disabled"] == true
        || security::blocked(&me, "member")
    {
        return Err("Operación no permitida".into());
    }
    let record: String =
        sqlx::query_scalar("SELECT data FROM records WHERE id=? AND kind='member'")
            .bind(member)
            .fetch_one(&mut gym.db)
            .await
            .map_err(err)?;
    let person: V = serde_json::from_str(&record).map_err(err)?;
    if token.is_empty() || s(&person, "qr") != token {
        return Err("El carné ha cambiado. Abre el perfil de nuevo".into());
    }
    Ok((s(&person, "phone").to_owned(), s(&me, "name").to_owned()))
}
fn profile() -> Result<PathBuf> {
    Ok(
        PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Perfil de Windows no disponible")?)
            .join("com.powergym.desktop"),
    )
}
fn main() {
    let args: Vec<_> = std::env::args().collect();
    if matches!(
        args.get(1).map(String::as_str),
        Some("--license-info" | "--activate-license")
    ) {
        let result = (|| -> Result<()> {
            let path = profile()?;
            let mut lic = license::License::open(path.clone())?;
            if args[1] == "--activate-license" {
                lic.activate(
                    &std::fs::read_to_string(args.get(2).ok_or("Falta el archivo")?)
                        .map_err(err)?,
                )?;
            }
            std::fs::write(path.join("license-info.json"), lic.status()?.to_string()).map_err(err)
        })();
        if result.is_err() {
            std::process::exit(1)
        }
        return;
    }
    if matches!(
        args.get(1).map(String::as_str),
        Some("--central" | "--import-branch")
    ) {
        let Ok(_instance) = profile().and_then(|dir| distribution::instance(&dir)) else {
            std::process::exit(1)
        };
        if let Err(e) = tauri::async_runtime::block_on(central::start(args)) {
            eprintln!("{e}");
            std::process::exit(1)
        }
        return;
    }
    #[cfg(debug_assertions)]
    if std::env::args().any(|s| s == "--sandbox") {
        use std::io::BufRead;
        tauri::async_runtime::block_on(async {
            let mut gym = Gym::open(None).await.unwrap();
            for line in std::io::stdin().lock().lines().map_while(|x| x.ok()) {
                let x: V = serde_json::from_str(&line).unwrap_or_default();
                println!(
                    "{}",
                    match gym.run(s(&x, "op"), x["v"].clone()).await {
                        Ok(v) => v,
                        Err(e) => json!({"error":e}),
                    }
                );
            }
        });
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            app.manage(distribution::instance(&dir).map_err(std::io::Error::other)?);
            app.manage(distribution::Pending::default());
            app.manage(Mutex::new(
                license::License::open(dir.clone()).map_err(std::io::Error::other)?,
            ));
            let mut gym = tauri::async_runtime::block_on(Gym::open(Some(dir)))
                .map_err(std::io::Error::other)?;
            if let Err(e) = tauri::async_runtime::block_on(gym.backup(true)) {
                gym.backup_warning = e;
            }
            app.manage(Mutex::new(gym));
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                if let Some(chat) = window.get_webview_window("whatsapp") {
                    let _ = chat.destroy();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            execute,
            open_chat,
            distribution::product,
            distribution::update
        ])
        .run(tauri::generate_context!())
        .expect("PowerGym");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn restore() {
        let dir = std::env::temp_dir().join(format!(
            "powergym-test-{}-{}",
            std::process::id(),
            Local::now().timestamp_millis()
        ));
        let mut g = Gym::open(Some(dir.clone())).await.unwrap();
        let auth = json!({"name":"A","password":"credentials","gym":"Gym","capacity":10});
        g.run("setup", auth.clone()).await.unwrap();
        let id = g
            .run(
                "member",
                json!({"name":"M","doc":"123","phone":"3000000000","photo":"data:image/png;base64,AA=="}),
            )
            .await
            .unwrap()["target"]
            .clone();
        g.run("issue_qr", json!({"member":id})).await.unwrap();
        g.run("contact", json!({"member":id,"consent":true}))
            .await
            .unwrap();
        let file = g.backup(false).await.unwrap();
        g.run("revoke_qr", json!({"member":id})).await.unwrap();
        let new_dir = dir.join("empty");
        std::fs::create_dir_all(new_dir.join("Copias")).unwrap();
        std::fs::copy(
            dir.join("Copias").join(&file),
            new_dir.join("Copias").join(&file),
        )
        .unwrap();
        let mut fresh = Gym::open(Some(new_dir)).await.unwrap();
        assert!(fresh
            .run(
                "initialize",
                json!({"file":file,"name":"A","current":"wrong"})
            )
            .await
            .is_err());
        let recovered = fresh
            .run(
                "initialize",
                json!({"file":file,"name":"A","current":"credentials"}),
            )
            .await
            .unwrap();
        assert_eq!(recovered["restored"], true);
        let data = fresh.run("login", auth.clone()).await.unwrap();
        assert_eq!(data["data"]["contact"][0]["consent"], false);
        assert_eq!(data["data"]["message"][0]["status"], "Anulado");
        assert_eq!(data["data"]["member"][0]["id"], id);
        assert!(data["data"]["member"][0]["qr"].is_null());
        fresh.db.close().await.unwrap();
        g.run("member", json!({"name":"New","doc":"124"}))
            .await
            .unwrap();
        assert!(g
            .run(
                "restore",
                json!({"file":file,"current":"wrong","confirmation":"RESTAURAR"})
            )
            .await
            .is_err());
        let damaged = dir.join("Copias").join("PowerGym-damaged.pgbak");
        std::fs::write(&damaged, b"damaged").unwrap();
        assert!(g.run("restore",json!({"file":"PowerGym-damaged.pgbak","current":"credentials","confirmation":"RESTAURAR"})).await.is_err());
        assert!(g
            .run("verify", json!({"file":"../powergym.sqlite"}))
            .await
            .is_err());
        assert_eq!(
            g.run("read", json!({})).await.unwrap()["data"]["member"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        let report = g.run("verify", json!({"file":file})).await.unwrap();
        assert_eq!(report["verification"]["members"], 1);
        let ok = g
            .run(
                "restore",
                json!({"file":file,"current":"credentials","confirmation":"RESTAURAR"}),
            )
            .await
            .unwrap();
        assert_eq!(ok["restored"], true);
        let mut restored = g;
        assert!(restored.run("read", json!({})).await.unwrap()["data"].is_null());
        let logged = restored.run("login", auth).await.unwrap();
        assert_eq!(logged["data"]["member"].as_array().unwrap().len(), 1);
        assert!(logged["data"]["member"][0]["qr"].is_null());
        assert!(logged["backups"]["files"]
            .as_array()
            .unwrap()
            .iter()
            .any(|x| x["type"] == "Antes de restaurar"));
        assert!(sqlx::query("DELETE FROM records WHERE kind='audit'")
            .execute(&mut restored.db)
            .await
            .is_err());
        assert!(restored.run("media", json!({"id":id})).await.unwrap()["photo"].is_string());
        restored
            .run(
                "user",
                json!({"name":"K","password":"credentials","role":"Quiosco"}),
            )
            .await
            .unwrap();
        let kiosk = restored
            .run("login", json!({"name":"K","password":"credentials"}))
            .await
            .unwrap();
        assert!(kiosk["data"]["member"].is_null());
        assert!(restored.run("media", json!({"id":id})).await.is_err());
        restored.db.close().await.unwrap();
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[tokio::test]
    async fn account_security() {
        let mut g = Gym::open(None).await.unwrap();
        let auth = json!({"name":"Admin","password":"first-long-test","capacity":1});
        g.run("setup", auth.clone()).await.unwrap();
        let code = g
            .run("new_code", json!({"current":"first-long-test"}))
            .await
            .unwrap()["result"]
            .clone();
        let recovery = json!({"name":"Admin","token":code,"password":"different-test","repeat":"different-test"});
        g.run("logout", json!({})).await.unwrap();
        let ok = g.run("recover", recovery.clone()).await.unwrap();
        assert_eq!(ok["recovered"], true);
        assert!(g.run("recover", recovery).await.is_err());
        assert!(g.run("login", auth).await.is_err());
        let state = g
            .run("login", json!({"name":"Admin","password":"different-test"}))
            .await
            .unwrap();
        assert!(
            !state.to_string().contains(code.as_str().unwrap())
                && !state.to_string().contains("$argon2")
        );
        let id = g
            .run(
                "user",
                json!({"name":"Desk","role":"Recepción","password":"first-long-test"}),
            )
            .await
            .unwrap()["target"]
            .clone();
        g.run(
            "permissions",
            json!({"id":id,"denied":["member","shift","subscribe"]}),
        )
        .await
        .unwrap();
        g.run("reset_password",json!({"id":id,"current":"different-test","password":"sample-password","repeat":"sample-password"})).await.unwrap();
        g.run("login", json!({"name":"Desk","password":"sample-password"}))
            .await
            .unwrap();
        for op in [
            "member",
            "open",
            "issue_qr",
            "cancel",
            "pay",
            "permissions",
            "backup",
        ] {
            assert_eq!(
                g.run(op, json!({"opening":5,"name":"M","doc":"2"}))
                    .await
                    .unwrap_err(),
                "Operación no permitida"
            );
        }
        g.run(
            "change_password",
            json!({"current":"sample-password","password":"another-pass","repeat":"another-pass"}),
        )
        .await
        .unwrap();
        g.run("logout", json!({})).await.unwrap();
        for _ in 0..5 {
            assert!(g
                .run("login", json!({"name":"Desk","password":"incorrect"}))
                .await
                .is_err());
        }
        assert!(g
            .run("login", json!({"name":"Desk","password":"another-pass"}))
            .await
            .unwrap_err()
            .contains("Demasiados"));
    }
    #[tokio::test]
    async fn operations() {
        let mut g = Gym::open(None).await.unwrap();
        macro_rules! run {
            ($o:expr,$v:tt) => {
                g.run($o, json!($v)).await.unwrap()
            };
        }
        let a = run!("setup",{"name":"A","password":"credentials","gym":"Gym","capacity":1});
        assert!(a["user"]["hash"].is_null());
        let m = run!("member",{"name":"M","doc":"1"})["target"].clone();
        let p = run!("plan",{"name":"P","days":30,"price":100,"limit":1})["target"].clone();
        let sub = json!({"member":m,"plan":p,"paid":50,"discount":0,"method":"Efectivo"});
        assert!(g.run("subscribe", sub.clone()).await.is_err());
        run!("open",{"opening":20});
        let a = g.run("subscribe", sub.clone()).await.unwrap();
        let id = &a["target"];
        run!("freeze",{"id":id,"member":m});
        assert_eq!(run!("access",{"doc":"1"})["result"]["status"], "Denegado");
        run!("freeze",{"id":id,"member":m});
        assert_eq!(run!("access",{"doc":"1"})["result"]["status"], "Entrada");
        assert_eq!(run!("access",{"doc":"1"})["result"]["status"], "Ignorado");
        run!("access",{"doc":"1","direction":"Salida","confirmed":true,"reason":"Salida rápida"});
        assert_eq!(
            run!("access",{"doc":"1","direction":"Entrada","confirmed":true,"reason":"Control de saldo"})
                ["result"]["status"],
            "Denegado"
        );
        let item = run!("product",{"name":"X","price":10})["target"].clone();
        assert!(g
            .run("sale", json!({"product":item,"qty":1,"method":"Efectivo"}))
            .await
            .is_err());
        run!("stock",{"product":item,"qty":2,"type":"Entrada","reason":"Inicial"});
        run!("sale",{"product":item,"qty":1,"method":"Efectivo"});
        let a = run!("close",{"actual":80});
        assert_eq!(a["data"]["shift"][0]["expected"], 80);
        run!("progress",{"member":m,"kg":70});
        run!("user",{"name":"B","password":"credentials","role":"Recepción"});
        run!("logout", {});
        let b = run!("login",{"name":"B","password":"credentials"});
        assert!(b["data"]["progress"].is_null() && b["data"]["user"].is_null());
        assert!(g
            .run("progress", json!({"member":m,"kg":50}))
            .await
            .is_err());
    }

    #[tokio::test]
    async fn promotions_apply_once_and_respect_limits() {
        let mut g = Gym::open(None).await.unwrap();
        g.run(
            "setup",
            json!({"name":"Admin","password":"credentials","gym":"Gym","capacity":20}),
        )
        .await
        .unwrap();
        let plan = g
            .run(
                "plan",
                json!({"name":"Mensual","days":30,"price":100000,"limit":0}),
            )
            .await
            .unwrap()["target"]
            .clone();
        let promo = g.run("promo", json!({"name":"Bienvenida","code":"WELCOME","kind":"Porcentaje","value":25,"max":1})).await.unwrap()["target"].clone();
        g.run("member", json!({"name":"Ana","doc":"A1"}))
            .await
            .unwrap();
        let member = g
            .run("member", json!({"name":"Luis","doc":"L1"}))
            .await
            .unwrap()["target"]
            .clone();
        g.run("open", json!({"opening":0})).await.unwrap();
        let sub = g.run("subscribe", json!({"member":member,"plan":plan,"promo":"welcome","discount":0,"paid":75000,"method":"Efectivo"})).await.unwrap();
        let saved = sub["data"]["sub"].as_array().unwrap().first().unwrap();
        assert_eq!(saved["price"], 75000);
        assert_eq!(
            sub["data"]["promo"].as_array().unwrap().first().unwrap()["uses"],
            1
        );
        let ana = g
            .run("member", json!({"name":"Sara","doc":"S1"}))
            .await
            .unwrap()["target"]
            .clone();
        assert!(g.run("subscribe", json!({"member":ana,"plan":plan,"promo":"WELCOME","discount":0,"paid":75000,"method":"Efectivo"})).await.is_err());
        let _ = promo;
    }

    #[tokio::test]
    async fn family_subscription_allows_linked_member_access() {
        let mut g = Gym::open(None).await.unwrap();
        g.run(
            "setup",
            json!({"name":"Admin","password":"credentials","gym":"Gym","capacity":20}),
        )
        .await
        .unwrap();
        let plan = g
            .run(
                "plan",
                json!({"name":"Familiar","days":30,"price":150000,"limit":0,"family_limit":2}),
            )
            .await
            .unwrap()["target"]
            .clone();
        let holder = g
            .run("member", json!({"name":"Titular","doc":"T1"}))
            .await
            .unwrap()["target"]
            .clone();
        g.run("member", json!({"name":"Familiar","doc":"F1"}))
            .await
            .unwrap();
        g.run("open", json!({"opening":0})).await.unwrap();
        g.run("subscribe", json!({"member":holder,"plan":plan,"family_members":"F1","discount":0,"paid":150000,"method":"Efectivo"})).await.unwrap();
        let access = g.run("access", json!({"doc":"F1"})).await.unwrap();
        assert_eq!(access["result"]["status"], "Entrada");
        let linked = access["result"]["member"].clone();
        let renewal = g
            .run(
                "subscribe",
                json!({"member":linked,"plan":plan,"paid":0,"discount":0}),
            )
            .await
            .unwrap();
        assert_eq!(
            renewal["data"]["sub"][0]["start"],
            (Local::now().date_naive() + Days::new(30)).to_string()
        );
        assert!(g
            .run(
                "freeze",
                json!({"member":holder,"id":renewal["data"]["sub"][1]["id"]})
            )
            .await
            .is_err());
    }
    #[test]
    fn renewal_window_and_small_sample() {
        let today = day("2026-12-01").unwrap();
        let mut r = vec![];
        assert_eq!(renewals(&r, today)["estimate"], V::Null);
        for id in 1..=10 {
            r.push(json!({"kind":"sub","member":id,"start":"2026-10-22","end":"2026-11-20"}));
            if id <= 5 {
                r.push(json!({"kind":"sub","member":id,"start":"2026-11-21","end":"2026-12-20"}));
            }
        }
        r.push(json!({"kind":"sub","member":1,"start":"2026-12-21","end":"2027-01-19"}));
        r.push(json!({"kind":"sub","member":2,"start":"2026-12-21","end":"2027-01-19","cancel":"Cambio"}));
        assert_eq!(
            renewals(&r, today),
            json!({"observed":10,"renewed":5,"upcoming":5,"scheduled":1,"estimate":3})
        );
    }
    #[tokio::test]
    async fn independent_qr_and_reader_code() {
        let mut g = Gym::open(None).await.unwrap();
        g.run(
            "setup",
            json!({"name":"A","password":"credentials","capacity":5}),
        )
        .await
        .unwrap();
        let id = g
            .run("member", json!({"name":"M","doc":"A","code":"card"}))
            .await
            .unwrap()["target"]
            .clone();
        let token = g.run("issue_qr", json!({"member":id})).await.unwrap()["data"]["member"][0]
            ["qr"]
            .clone();
        assert_eq!(
            g.run("access", json!({"doc":token})).await.unwrap()["result"]["reason"],
            "Sin membresía vigente"
        );
        g.run("revoke_qr", json!({"member":id})).await.unwrap();
        for (doc, expected) in [
            (token, json!(0)),
            (json!("card"), id.clone()),
            (json!("A"), id.clone()),
        ] {
            assert_eq!(
                g.run("access", json!({"doc":doc})).await.unwrap()["result"]["member"],
                expected
            );
        }
        g.run(
            "user",
            json!({"name":"K","password":"credentials","role":"Quiosco"}),
        )
        .await
        .unwrap();
        g.run("login", json!({"name":"K","password":"credentials"}))
            .await
            .unwrap();
        assert!(g.run("issue_qr", json!({"member":id})).await.is_err());
    }
}
