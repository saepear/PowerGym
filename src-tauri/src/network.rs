use super::*;
pub struct Remote {
    url: String,
    branch: String,
    token: String,
    label: String,
    revision: i64,
    client: reqwest::Client,
}
impl Remote {
    pub fn session(&self) -> &str {
        &self.token
    }
    fn new(v: &V) -> Result<Self> {
        let mut u =
            tauri::Url::parse(need(v, "url")?).map_err(|_| "Escribe la URL del servidor")?;
        if !(u.scheme() == "https"
            || u.scheme() == "http" && matches!(u.host_str(), Some("localhost" | "127.0.0.1")))
            || !u.username().is_empty()
            || u.password().is_some()
            || u.query().is_some()
            || u.fragment().is_some()
            || u.path() != "/"
        {
            return Err("Usa la dirección HTTPS del servidor sin rutas ni credenciales".into());
        }
        u.set_path("/v1/powergym");
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(std::time::Duration::from_secs(20))
            .build()
            .map_err(err)?;
        Ok(Self {
            url: u.to_string(),
            branch: s(v, "branch").to_string(),
            token: String::new(),
            label: String::new(),
            revision: 0,
            client,
        })
    }
    pub async fn send(&mut self, op: &str, v: V) -> Result<V> {
        let mut v = v;
        let base = v
            .as_object_mut()
            .and_then(|obj| obj.remove("_base"))
            .and_then(|a| a.as_i64())
            .unwrap_or(self.revision);
        let response=self.client.post(&self.url).json(&json!({"op":op,"v":v,"branch":self.branch,"revision":base,"token":self.token})).send().await.map_err(|_|"Sin conexión con la sede. Verifica el historial antes de repetir cualquier operación.")?;
        if !response.status().is_success() {
            return Err(format!("Servidor no disponible ({})", response.status()));
        }
        let mut a: V = response
            .json()
            .await
            .map_err(|_| "Respuesta central inválida")?;
        if let Some(e) = a["error"].as_str() {
            return Err(e.into());
        }
        if op == "manage" {
            return Ok(a);
        }
        if a["expired"] == true || op == "logout" {
            self.token.clear();
            a = json!({"setup":false,"expired":op!="logout"});
        }
        if op == "login" {
            self.token = need(&a, "token")?.to_owned();
            a.as_object_mut().unwrap().remove("token");
        }
        if !s(&a, "label").is_empty() {
            self.label = s(&a, "label").into();
        }
        if !matches!(op, "media" | "history" | "chat") && a["revision"].is_number() {
            self.revision = n(&a, "revision");
        }
        if !a.is_object() || self.label.is_empty() {
            return Err("Respuesta central inválida".into());
        }
        a["site"] = json!({"branch":self.branch,"label":self.label,"revision":self.revision});
        Ok(a)
    }
}
impl Gym {
    pub async fn route(&mut self, op: &str, v: V) -> Result<V> {
        if matches!(op, "connect" | "local" | "manage") {
            if self.user != 0 || self.remote.as_ref().is_some_and(|r| !r.token.is_empty()) {
                return Err("Cierra la sesión antes de cambiar de sede".into());
            }
            if op == "local" {
                self.remote = None;
                return self.run("read", json!({})).await;
            }
            let mut remote = Remote::new(&v)?;
            if op == "manage" {
                return remote.send(op, v).await;
            }
            let a = remote.send(op, json!({})).await?;
            self.remote = Some(remote);
            return Ok(a);
        }
        if let Some(r) = self.remote.as_mut() {
            if r.token.is_empty() && op == "read" {
                return r.send("connect", json!({})).await;
            }
            return r.send(op, v).await;
        }
        self.run(op, v).await
    }
}
