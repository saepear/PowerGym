use super::*;
use std::{fs::File, time::Duration};
use tauri_plugin_updater::{Update, UpdaterExt};

const PACKAGE: &str =
    "https://raw.githubusercontent.com/saepear/PowerGym/develop/updates/PowerGym-Setup.exe";
#[derive(Default)]
pub struct Pending(pub Mutex<Option<(Update, Vec<u8>)>>);

pub fn instance(dir: &std::path::Path) -> Result<File> {
    std::fs::create_dir_all(dir).map_err(err)?;
    let f = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("running.lock"))
        .map_err(err)?;
    f.try_lock_shared()
        .map_err(|_| "Hay una actualización en curso")?;
    Ok(f)
}

#[tauri::command]
pub async fn product(
    window: tauri::WebviewWindow,
    license: tauri::State<'_, Mutex<license::License>>,
    op: String,
    code: String,
) -> Result<V> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    let mut license = license.lock().await;
    match op.as_str() {
        "activate" => license.activate(&code)?,
        "status" => {}
        _ => return Err("Opción desconocida".into()),
    }
    license.status()
}

#[tauri::command]
pub async fn update(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, Mutex<Gym>>,
    pending: tauri::State<'_, Pending>,
    instance: tauri::State<'_, File>,
    op: String,
) -> Result<V> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    let mut slot = pending
        .0
        .try_lock()
        .map_err(|_| "Ya hay una actualización en curso")?;
    if op == "check" {
        let updater = window
            .updater_builder()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(err)?;
        let Some(release) = updater.check().await.map_err(|_| {
            "No se pudo consultar el canal de actualizaciones. Comprueba tu conexión."
        })?
        else {
            *slot = None;
            return Ok(json!({"ready":false}));
        };
        if release.download_url.as_str() != PACKAGE {
            return Err("Origen de actualización no autorizado".into());
        }
        let info = json!({"version":release.version,"ready":true,"notes":release.body});
        if slot.as_ref().is_none_or(|(old, _)| {
            old.signature != release.signature || old.version != release.version
        }) {
            let bytes = release
                .download(|_, _| {}, || {})
                .await
                .map_err(|_| "No se pudo descargar o verificar la actualización")?;
            release
                .verify(&bytes)
                .map_err(|_| "Firma de actualización inválida")?;
            *slot = Some((release, bytes));
        }
        return Ok(info);
    }
    if op != "install" {
        return Err("Opción desconocida".into());
    }
    let (release, bytes) = slot.as_ref().ok_or("Primero busca una actualización")?;
    let mut gym = state.lock().await;
    if gym.user != 0 || gym.remote.as_ref().is_some_and(|r| !r.session().is_empty()) {
        return Err("Cierra sesión antes de actualizar".into());
    }
    let open:bool=sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM records WHERE kind='shift' AND json_extract(data,'$.closed') IS NULL)").fetch_one(&mut gym.db).await.map_err(err)?;
    if open {
        return Err("Cierra el turno de caja local antes de actualizar".into());
    }
    release
        .verify(bytes)
        .map_err(|_| "Firma de actualización inválida")?;
    instance.unlock().map_err(err)?;
    if instance.try_lock().is_err() {
        instance.try_lock_shared().map_err(err)?;
        return Err("Cierra las otras ventanas de PowerGym y detén la central de este perfil antes de actualizar".into());
    }
    let result = async {
        gym.snapshot(true, true).await?;
        release.install(bytes).map_err(err)?;
        Ok(json!({"installed":true}))
    }
    .await;
    instance.unlock().map_err(err)?;
    instance.try_lock_shared().map_err(err)?;
    result
}

#[cfg(test)]
#[test]
fn signed_package() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use minisign_verify::{PublicKey, Signature};
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../updates");
    let manifest: V =
        serde_json::from_slice(&std::fs::read(path.join("latest.json")).unwrap()).unwrap();
    let pack = &manifest["platforms"]["windows-x86_64"];
    assert_eq!(pack["url"], PACKAGE);
    assert_eq!(manifest["version"], env!("CARGO_PKG_VERSION"));
    let decode = |v: &str| String::from_utf8(STANDARD.decode(v.trim()).unwrap()).unwrap();
    let key = PublicKey::decode(&decode(include_str!("../updater.pub"))).unwrap();
    let sig = Signature::decode(&decode(s(pack, "signature"))).unwrap();
    let mut bytes = std::fs::read(path.join("PowerGym-Setup.exe")).unwrap();
    key.verify(&bytes, &sig, true).unwrap();
    assert!(sig
        .trusted_comment()
        .split('\t')
        .any(|k| k == format!("version:{}", manifest["version"].as_str().unwrap())));
    bytes[0] ^= 1;
    assert!(key.verify(&bytes, &sig, true).is_err());
}
