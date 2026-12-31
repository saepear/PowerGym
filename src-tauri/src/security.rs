use super::*;

pub fn hash(value: &str) -> Result<String> {
    Argon2::default()
        .hash_password(value.as_bytes(), &SaltString::generate(&mut OsRng))
        .map(|v| v.to_string())
        .map_err(err)
}
fn matches_hash(value: &str, digest: &str) -> bool {
    PasswordHash::new(digest).is_ok_and(|h| {
        Argon2::default()
            .verify_password(value.as_bytes(), &h)
            .is_ok()
    })
}
pub fn confirm(me: &V, v: &V) -> Result<()> {
    if !matches_hash(s(v, "current"), s(me, "hash")) {
        return Err("La contraseña actual es incorrecta".into());
    }
    Ok(())
}
pub fn replace(account: &mut V, v: &V) -> Result<()> {
    let password = need(v, "password")?;
    if password.chars().count() < 10 || password != s(v, "repeat") {
        return Err("Usa al menos 10 caracteres y confirma la misma contraseña".into());
    }
    if matches_hash(password, s(account, "hash")) {
        return Err("Elige una contraseña distinta de la anterior".into());
    }
    account["hash"] = hash(password)?.into();
    account.as_object_mut().unwrap().remove("recovery");
    Ok(())
}
pub fn token() -> String {
    let mut bytes = [0u8; 16];
    OsRng.fill_bytes(&mut bytes);
    bytes
        .chunks(4)
        .map(|a| a.iter().map(|b| format!("{b:02X}")).collect::<String>())
        .collect::<Vec<_>>()
        .join("-")
}
pub fn public(account: &mut V) {
    let has = account["recovery"].is_string();
    let object = account.as_object_mut().unwrap();
    object.remove("hash");
    object.remove("recovery");
    account["has_recovery"] = has.into();
}
pub fn blocked(me: &V, op: &str) -> bool {
    let key = match op {
        "redeem" | "refer" => "loyalty",
        "issue_qr" | "revoke_qr" => "member",
        "pay" | "freeze" | "cancel" => "subscribe",
        "open" | "close" => "shift",
        "session" | "cancel_event" => "class",
        _ => op,
    };
    me["denied"]
        .as_array()
        .is_some_and(|d| d.iter().any(|v| v == key))
}
pub fn permissions(account: &mut V, v: &V) -> Result<()> {
    let allowed: &[&str] = match s(account, "role") {
        "Recepción" => &[
            "member",
            "subscribe",
            "access",
            "loyalty",
            "shift",
            "movement",
            "sale",
            "refund",
            "stock",
            "reserve",
        ],
        "Entrenador" => &["routine", "class", "reserve"],
        _ => return Err("El perfil tiene permisos fijos".into()),
    };
    let denied = v["denied"].as_array().ok_or("Selecciona los permisos")?;
    if denied
        .iter()
        .any(|d| !allowed.contains(&d.as_str().unwrap_or("")))
    {
        return Err("Permiso fuera del rol".into());
    }
    account["denied"] = v["denied"].clone();
    Ok(())
}
pub fn diff(_kind: &str, old: &V, new: &V) -> Vec<V> {
    let mut delta = vec![];
    for (k, value) in new.as_object().unwrap() {
        if k == "kind" || k == "id" || k == "at" || &old[k] == value {
            continue;
        }
        let visible = matches!(
            k.as_str(),
            "name"
                | "disabled"
                | "role"
                | "denied"
                | "physical"
                | "trainer"
                | "price"
                | "cost"
                | "amount"
                | "qty"
                | "min"
                | "days"
                | "capacity"
                | "renew_days"
                | "idle_days"
                | "method"
                | "category"
                | "paid"
                | "discount"
                | "start"
                | "end"
                | "points"
                | "event"
                | "reward"
                | "enabled"
                | "bonus"
                | "expiry"
                | "renew"
                | "visit"
                | "refer"
                | "step"
                | "rank"
                | "gold"
                | "silver"
                | "months"
                | "silver_bonus"
                | "gold_bonus"
                | "used"
                | "limit"
                | "family_limit"
                | "freeze"
                | "state"
                | "next"
                | "closed"
                | "actual"
                | "expected"
                | "cancelled"
                | "waiting"
                | "duration"
                | "date"
                | "status"
                | "expires"
                | "supplier_id"
                | "opening"
                | "discount_kind"
                | "discount_value"
                | "max"
                | "uses"
                | "member"
                | "plan"
                | "class"
        );
        let printable = |a: &V| {
            if visible {
                a.clone()
            } else if a.is_null() {
                V::Null
            } else {
                json!("Reservado")
            }
        };
        if !visible && old.is_null() {
            continue;
        }
        delta.push(json!({"field":k,"before":printable(&old[k]),"after":printable(value)}));
    }
    if old["recovery"].is_string() && new["recovery"].is_null() {
        delta.push(json!({"field":"recovery","before":"Activo","after":"Invalidado"}))
    }
    delta
}
pub async fn log(
    db: &mut SqliteConnection,
    actor: &str,
    op: &str,
    label: &str,
    target: i64,
) -> Result<()> {
    let audit = json!({"at":Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),"name":label,"op":op,"actor":actor,"target":target});
    sqlx::query("INSERT INTO records(kind,data) VALUES('audit',?)")
        .bind(audit.to_string())
        .execute(db)
        .await
        .map_err(err)?;
    Ok(())
}
pub async fn authenticate(
    db: &mut SqliteConnection,
    records: &[V],
    v: &V,
    recover: bool,
) -> Result<i64> {
    let name = s(v, "name").to_lowercase();
    let account = rows(records, "user").find(|x| s(x, "name").to_lowercase() == name);
    let key = account.map_or(0, |x| n(x, "id"));
    let now = Local::now().timestamp();
    let attempts: i64 =
        sqlx::query_scalar("SELECT count(*) FROM failures WHERE account=? AND stamp>?")
            .bind(key)
            .bind(now - 60)
            .fetch_one(&mut *db)
            .await
            .map_err(err)?;
    if attempts >= 5 {
        return Err("Demasiados intentos. Espera un minuto antes de volver a intentar".into());
    }
    let (field, secret) = if recover {
        ("recovery", s(v, "token"))
    } else {
        ("hash", s(v, "password"))
    };
    let digest = account.map_or("", |u| s(u, field));
    let valid = if digest.is_empty() {
        let _ = hash(secret)?;
        false
    } else {
        matches_hash(secret, digest)
    };
    if !valid || account.is_none_or(|u| u["disabled"] == true) {
        sqlx::query("DELETE FROM failures WHERE stamp<=?")
            .bind(now - 60)
            .execute(&mut *db)
            .await
            .map_err(err)?;
        sqlx::query("INSERT INTO failures(account,stamp) VALUES(?,?)")
            .bind(key)
            .bind(now)
            .execute(&mut *db)
            .await
            .map_err(err)?;
        log(
            db,
            "Sin sesión",
            if recover {
                "recover_failed"
            } else {
                "login_failed"
            },
            if recover {
                "Recuperación fallida"
            } else {
                "Inicio de sesión fallido"
            },
            key,
        )
        .await?;
        return Err(if recover {
            "Usuario o código incorrecto"
        } else {
            "Credenciales incorrectas"
        }
        .into());
    }
    sqlx::query("DELETE FROM failures WHERE account=?")
        .bind(key)
        .execute(db)
        .await
        .map_err(err)?;
    Ok(key)
}
