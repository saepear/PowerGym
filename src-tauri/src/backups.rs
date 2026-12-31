use super::*;
use serde::{Deserialize, Serialize};
use std::{fs, io::Write, path::Path};

#[cfg(windows)]
pub(crate) fn crypt(data: &[u8], protect: bool) -> Result<Vec<u8>> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len().try_into().map_err(err)?,
        pbData: data.as_ptr() as *mut _,
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // DPAPI allocates the output with LocalAlloc. Copy while live, then release exactly once.
    unsafe {
        let ok = if protect {
            CryptProtectData(
                &input,
                null(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 || out.pbData.is_null() {
            return Err(
                "Windows no pudo procesar la copia. Comprueba la integridad y el perfil de Windows"
                    .into(),
            );
        }
        let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(bytes)
    }
}
#[cfg(not(windows))]
pub(crate) fn crypt(_: &[u8], _: bool) -> Result<Vec<u8>> {
    Err("Las copias protegidas requieren Windows".into())
}

#[derive(Serialize, Deserialize)]
struct Snapshot {
    version: u32,
    origin: String,
    records: Vec<(i64, String, String)>,
    media: Vec<(i64, String, String)>,
}
impl Snapshot {
    async fn read(db: &mut SqliteConnection) -> Result<Self> {
        let origin = sqlx::query_scalar("SELECT origin FROM installation")
            .fetch_one(&mut *db)
            .await
            .map_err(err)?;
        let records = sqlx::query_as("SELECT id,kind,data FROM records ORDER BY id")
            .fetch_all(&mut *db)
            .await
            .map_err(err)?;
        let media = sqlx::query_as("SELECT member,kind,body FROM media")
            .fetch_all(db)
            .await
            .map_err(err)?;
        Ok(Self {
            version: 1,
            origin,
            records,
            media,
        })
    }
    fn save(&self, path: &Path) -> Result<()> {
        let raw = serde_json::to_vec(self).map_err(err)?;
        let bytes = crypt(&raw, true)?;
        if crypt(&bytes, false)? != raw {
            return Err("No se pudo verificar el cifrado".into());
        }
        let temp = path.with_extension(format!("{}.tmp", security::token()));
        let mut file = fs::File::create_new(&temp).map_err(err)?;
        let write = file.write_all(&bytes).and_then(|_| file.sync_all());
        drop(file);
        if let Err(e) = write.and_then(|_| fs::rename(&temp, path)) {
            let _ = fs::remove_file(temp);
            return Err(err(e));
        }
        Ok(())
    }
    fn load(path: &Path, origin: &str) -> Result<Self> {
        let bytes = fs::read(path).map_err(err)?;
        let snap: Self = serde_json::from_slice(&crypt(&bytes, false)?)
            .map_err(|_| "Formato de copia inválido")?;
        if (!origin.is_empty() && snap.origin != origin)
            || snap.version != 1
            || !snap.records.iter().any(|(_, k, _)| k == "settings")
        {
            return Err("Copia incompatible con esta instalación".into());
        }
        for (_, _, data) in &snap.records {
            if !serde_json::from_str::<V>(data).is_ok_and(|a| a.is_object()) {
                return Err("Registro dañado".into());
            }
        }
        Ok(snap)
    }
    async fn apply(self, db: &mut SqliteConnection, fresh: bool) -> Result<()> {
        // The surrounding IMMEDIATE transaction rolls back data and DDL together.
        let mut qr = std::collections::HashMap::new();
        if fresh {
            sqlx::query("UPDATE installation SET origin=?")
                .bind(&self.origin)
                .execute(&mut *db)
                .await
                .map_err(err)?;
        } else {
            let current: Vec<(i64, Option<String>)> = sqlx::query_as(
                "SELECT id,json_extract(data,'$.qr') FROM records WHERE kind='member'",
            )
            .fetch_all(&mut *db)
            .await
            .map_err(err)?;
            qr.extend(current);
            for sql in [
                "DROP TRIGGER retain",
                "DELETE FROM records WHERE kind NOT IN ('user','audit')",
                "DELETE FROM media",
                "CREATE TRIGGER retain BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;"
            ]{
                sqlx::query(sql).execute(&mut *db).await.map_err(err)?;
            }
        }
        for (id, k, mut data) in self.records {
            if !fresh && (k == "user" || k == "audit") {
                continue;
            }
            // Restoring an earlier snapshot must never re-enable a revoked pass.
            if k == "member" {
                let mut m: V = serde_json::from_str(&data).map_err(err)?;
                m["qr"] = json!(qr.get(&id));
                data = m.to_string();
            }
            // A snapshot can predate a consent withdrawal or an actual delivery.
            if matches!(k.as_str(), "contact" | "message" | "comm_rule") {
                let mut a: V = serde_json::from_str(&data).map_err(err)?;
                match k.as_str() {
                    "contact" => {
                        a["consent"] = false.into();
                        a["offers"] = false.into();
                    }
                    "comm_rule" => a["mode"] = "Revisión".into(),
                    "message"
                        if matches!(
                            s(&a, "status"),
                            "Pendiente" | "Preparado" | "Error" | "En proceso" | "Por verificar"
                        ) =>
                    {
                        a["status"] = "Anulado".into()
                    }
                    _ => (),
                }
                data = a.to_string();
            }
            if fresh && k == "user" {
                let mut u: V = serde_json::from_str(&data).map_err(err)?;
                u.as_object_mut().unwrap().remove("recovery");
                data = u.to_string();
            }
            sqlx::query("INSERT INTO records(id,kind,data) VALUES(?,?,?)")
                .bind(id)
                .bind(k)
                .bind(data)
                .execute(&mut *db)
                .await
                .map_err(err)?;
        }
        for (member, kind, body) in self.media {
            sqlx::query("INSERT INTO media VALUES(?,?,?)")
                .bind(member)
                .bind(kind)
                .bind(body)
                .execute(&mut *db)
                .await
                .map_err(err)?;
        }
        let check: String = sqlx::query_scalar("PRAGMA integrity_check")
            .fetch_one(db)
            .await
            .map_err(err)?;
        if check != "ok" {
            return Err("La comprobación de integridad no pasó".into());
        }
        Ok(())
    }
}

fn folder(dir: &Option<PathBuf>) -> Result<PathBuf> {
    let path = dir
        .as_ref()
        .ok_or("Disponible en la aplicación de escritorio")?
        .join("Copias");
    fs::create_dir_all(&path).map_err(err)?;
    Ok(path)
}
fn catalog(path: &Path) -> Result<Vec<V>> {
    let mut files = vec![];
    for f in fs::read_dir(path).map_err(err)? {
        let f = f.map_err(err)?;
        let name = f.file_name().to_string_lossy().to_string();
        if !f.file_type().map_err(err)?.is_file()
            || !name.starts_with("PowerGym-")
            || !name.ends_with(".pgbak")
        {
            continue;
        }
        let kind = if name.ends_with("-auto.pgbak") {
            "Diaria"
        } else if name.ends_with("-previa.pgbak") {
            "Antes de restaurar"
        } else {
            "Manual"
        };
        files.push(json!({"file":name,"type":kind,"size":f.metadata().map_err(err)?.len()}));
    }
    files.sort_by(|a, b| s(b, "file").cmp(s(a, "file")));
    Ok(files)
}
pub fn summary(dir: &Option<PathBuf>, warning: &str) -> V {
    if dir.is_none() {
        return V::Null;
    }
    match folder(dir).and_then(|p| Ok((catalog(&p)?, p))) {
        Ok((files, path)) => json!({"files":files,"folder":path,"warning":warning}),
        Err(e) => json!({"files":[],"warning":e}),
    }
}
fn filename(kind: &str) -> String {
    format!(
        "PowerGym-{}-{kind}.pgbak",
        Local::now().format("%Y-%m-%d_%H%M%S%6f")
    )
}
impl Gym {
    pub async fn backup(&mut self, auto: bool) -> Result<String> {
        self.snapshot(auto, false).await
    }
    pub async fn snapshot(&mut self, auto: bool, upgrade: bool) -> Result<String> {
        let path = folder(&self.dir)?;
        let mut tx = self.db.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
        let is_setup: i64 =
            sqlx::query_scalar("SELECT count(*) FROM records WHERE kind='settings'")
                .fetch_one(&mut *tx)
                .await
                .map_err(err)?;
        if is_setup == 0 {
            return Ok(String::new());
        }
        let kind = if upgrade {
            "previa"
        } else if auto {
            "auto"
        } else {
            "manual"
        };
        if auto && !upgrade {
            let prefix = format!("PowerGym-{}_", Local::now().format("%Y-%m-%d"));
            if catalog(&path)?
                .iter()
                .any(|f| s(f, "file").starts_with(&prefix) && f["type"] == "Diaria")
            {
                return Ok(String::new());
            }
        }
        let name = filename(kind);
        let actor = if auto {
            "Sistema".to_string()
        } else {
            sqlx::query_scalar("SELECT json_extract(data,'$.name') FROM records WHERE id=? AND kind='user' AND json_extract(data,'$.role')='Administrador' AND coalesce(json_extract(data,'$.disabled'),0)=0").bind(self.user).fetch_one(&mut *tx).await.map_err(err)?
        };
        Snapshot::read(&mut tx).await?.save(&path.join(&name))?;
        security::log(
            &mut tx,
            &actor,
            "backup",
            &format!("Copia creada · {name}"),
            0,
        )
        .await?;
        tx.commit().await.map_err(err)?;
        if auto {
            for f in catalog(&path)?
                .iter()
                .filter(|x| x["type"] == "Diaria")
                .skip(14)
            {
                fs::remove_file(path.join(s(f, "file"))).map_err(err)?;
            }
        }
        Ok(name)
    }
}
pub async fn initialize(db: &mut SqliteConnection, dir: &Option<PathBuf>, v: &V) -> Result<()> {
    let path = folder(dir)?;
    let file = need(v, "file")?;
    if !catalog(&path)?.iter().any(|x| x["file"] == file) {
        return Err("Copia no disponible".into());
    }
    let source = Snapshot::load(&path.join(file), "")?;
    let name = need(v, "name")?.to_lowercase();
    let admin = source
        .records
        .iter()
        .filter(|(_, k, _)| k == "user")
        .filter_map(|(_, _, d)| serde_json::from_str::<V>(d).ok())
        .find(|u| {
            u["role"] == "Administrador"
                && u["disabled"] != true
                && s(u, "name").to_lowercase() == name
        });
    let ok = admin.is_some_and(|u| security::confirm(&u, v).is_ok());
    if !ok {
        return Err("Comprueba las credenciales de administrador de la copia".into());
    }
    source.apply(db, true).await?;
    security::log(
        db,
        &name,
        "restore",
        &format!("Recuperación inicial · {file}"),
        0,
    )
    .await
}
pub async fn manage(
    db: &mut SqliteConnection,
    dir: &Option<PathBuf>,
    me: &V,
    v: &V,
    restore: bool,
) -> Result<V> {
    let path = folder(dir)?;
    let file = need(v, "file")?;
    if !catalog(&path)?.iter().any(|x| x["file"] == file) {
        return Err("Selecciona una copia registrada".into());
    }
    let origin: String = sqlx::query_scalar("SELECT origin FROM installation")
        .fetch_one(&mut *db)
        .await
        .map_err(err)?;
    let source = Snapshot::load(&path.join(file), &origin)?;
    let mut report = json!({"file":file,"members":source.records.iter().filter(|(_,k,_)|k=="member").count(),"payments":source.records.iter().filter(|(_,k,_)|k=="payment").count(),"media":source.media.len()});
    if restore {
        if s(v, "confirmation") != "RESTAURAR" {
            return Err("Escribe RESTAURAR para confirmar".into());
        }
        security::confirm(me, v)?;
        let previous = filename("previa");
        Snapshot::read(db).await?.save(&path.join(&previous))?;
        source.apply(db, false).await?;
        report["previous"] = previous.into();
    }
    Ok(report)
}
