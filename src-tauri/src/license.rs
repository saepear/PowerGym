use super::*;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::{fs, io::Write, path::Path};

const ISSUER: &str = include_str!("../issuer.pub");
const INVALID: &str = "La licencia no es válida para esta instalación";
#[derive(Serialize, Deserialize, Clone)]
struct Identity {
    device: String,
    first: NaiveDate,
    last: NaiveDate,
}
#[derive(Deserialize, Debug)]
#[serde(deny_unknown_fields)]
struct Grant {
    product: String,
    device: String,
    customer: String,
    issued: NaiveDate,
    expires: Option<NaiveDate>,
    serial: String,
}

fn verify(code: &str, device: &str, today: NaiveDate, key: &str) -> Result<Grant> {
    if code.len() > 4096 {
        return Err(INVALID.into());
    }
    let (payload, sig) = code.trim().split_once('.').ok_or(INVALID)?;
    let bytes: [u8; 32] = B64
        .decode(key.trim())
        .map_err(|_| INVALID)?
        .try_into()
        .map_err(|_| INVALID)?;
    let sig = Signature::from_slice(&B64.decode(sig).map_err(|_| INVALID)?).map_err(|_| INVALID)?;
    VerifyingKey::from_bytes(&bytes)
        .map_err(|_| INVALID)?
        .verify_strict(payload.as_bytes(), &sig)
        .map_err(|_| INVALID)?;
    let grant: Grant =
        serde_json::from_slice(&B64.decode(payload).map_err(|_| INVALID)?).map_err(|_| INVALID)?;
    if grant.device != device
        || grant.product != "PowerGym"
        || grant.customer.trim().is_empty()
        || grant.serial.is_empty()
        || grant.issued > today
        || grant.expires.is_some_and(|d| d < grant.issued)
    {
        return Err(INVALID.into());
    }
    Ok(grant)
}
fn atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let tmp = path.with_extension(format!("{}.tmp", security::token()));
    let mut f = fs::File::create_new(&tmp).map_err(err)?;
    f.write_all(bytes).map_err(err)?;
    f.sync_all().map_err(err)?;
    drop(f);
    fs::rename(tmp, path).map_err(err)
}
pub struct License {
    dir: PathBuf,
    id: Identity,
    code: String,
}
impl License {
    pub fn open(dir: PathBuf) -> Result<Self> {
        fs::create_dir_all(&dir).map_err(err)?;
        let today = Local::now().date_naive();
        let file = dir.join("device.dpapi");
        let id = if file.try_exists().map_err(err)? {
            serde_json::from_slice(&backups::crypt(&fs::read(&file).map_err(err)?, false)?)
                .map_err(err)?
        } else {
            let fresh = Identity {
                device: security::token(),
                first: today,
                last: today,
            };
            let data = backups::crypt(&serde_json::to_vec(&fresh).map_err(err)?, true)?;
            let mut f = fs::File::create_new(file).map_err(err)?;
            f.write_all(&data).map_err(err)?;
            f.sync_all().map_err(err)?;
            fresh
        };
        let code = match fs::read_to_string(dir.join("activation.pglic")) {
            Ok(v) => v,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
            Err(e) => return Err(err(e)),
        };
        Ok(Self { dir, id, code })
    }
    pub fn activate(&mut self, code: &str) -> Result<()> {
        let today = Local::now().date_naive();
        let grant = verify(code, &self.id.device, today, ISSUER)?;
        if grant.expires.is_some_and(|d| d < today) {
            return Err("La licencia ya venció".into());
        }
        if today < self.id.last {
            return Err("Revisa la fecha del equipo".into());
        }
        if let Ok(old) = verify(&self.code, &self.id.device, today, ISSUER) {
            if grant.issued < old.issued
                || grant
                    .expires
                    .is_some_and(|end| old.expires.is_none_or(|d| d > end))
            {
                return Err("La licencia actual tiene mayor vigencia".into());
            }
        }
        atomic(&self.dir.join("activation.pglic"), code.trim().as_bytes())?;
        self.code = code.trim().to_string();
        Ok(())
    }
    pub fn status(&mut self) -> Result<V> {
        let today = Local::now().date_naive();
        if self.id.last < today {
            let mut id = self.id.clone();
            id.last = today;
            atomic(
                &self.dir.join("device.dpapi"),
                &backups::crypt(&serde_json::to_vec(&id).map_err(err)?, true)?,
            )?;
            self.id = id;
        }
        let grant = verify(&self.code, &self.id.device, today, ISSUER).ok();
        let trial = self.code.is_empty();
        let end = if trial {
            Some(self.id.first + Days::new(29))
        } else {
            grant.as_ref().and_then(|g| g.expires)
        };
        let status = if today < self.id.last {
            "Revisa la fecha del equipo"
        } else if !trial && grant.is_none() {
            "Licencia inválida"
        } else if end.is_some_and(|d| d < today) {
            "Vencida"
        } else if trial {
            "Prueba"
        } else {
            "Activa"
        };
        Ok(
            json!({"device":self.id.device,"version":env!("CARGO_PKG_VERSION"),"customer":grant.as_ref().map(|g|&g.customer),"serial":grant.as_ref().map(|g|&g.serial),"status":status,"expires":end,"days":end.map(|d|((d-today).num_days()+1).max(0)),"active":matches!(status,"Activa"|"Prueba")}),
        )
    }
}

pub fn allowed(op: &str) -> bool {
    matches!(
        op,
        "login"
            | "read"
            | "history"
            | "media"
            | "logout"
            | "backup"
            | "verify"
            | "recover"
            | "poll"
            | "local"
            | "connect"
            | "close"
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    #[test]
    fn signed_grants() {
        let key = SigningKey::from_bytes(&[7; 32]);
        let public = B64.encode(key.verifying_key().as_bytes());
        let today = day("2026-01-01").unwrap();
        let payload=B64.encode(json!({"device":"A","customer":"Test","issued":today,"expires":null,"serial":"1","product":"PowerGym"}).to_string());
        let token = format!(
            "{payload}.{}",
            B64.encode(key.sign(payload.as_bytes()).to_bytes())
        );
        assert!(verify(&token, "A", today, &public)
            .unwrap()
            .expires
            .is_none());
        assert!(verify(&token, "B", today, &public).is_err());
        assert!(verify(&token, "A", today, ISSUER).is_err());
        assert!(verify(&token, "A", today - Days::new(1), &public).is_err());
        assert!(verify(&format!("A{token}"), "A", today, &public).is_err());
    }
    #[cfg(windows)]
    #[test]
    fn protected_trial() {
        let path = std::env::temp_dir().join(security::token());
        let mut license = License::open(path.clone()).unwrap();
        assert_eq!(license.status().unwrap()["days"], 30);
        assert_eq!(
            License::open(path.clone()).unwrap().id.device,
            license.id.device
        );
        license.id.first = license.id.first - Days::new(30);
        assert_eq!(license.status().unwrap()["active"], false);
        assert!(allowed("backup") && !allowed("sale"));
        assert!(license.activate("bad").is_err());
        fs::remove_file(path.join("device.dpapi")).unwrap();
        fs::remove_dir(path).unwrap();
    }
}
