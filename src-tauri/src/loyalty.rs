use super::*;
use std::collections::HashMap;

type Changes<'a> = Vec<(&'a str, V)>;

pub fn config(r: &[V]) -> V {
    rows(r,"program").next().cloned().unwrap_or_else(||json!({"enabled":false,"visit":2,"renew":50,"step":1000,"refer":100,"expiry":365,"months":12,"bonus":25,"silver":500,"gold":1500,"silver_bonus":10,"gold_bonus":20}))
}
fn code(mid: i64) -> String {
    format!("PG-R{mid:06}")
}
fn tier(score: i64, c: &V) -> i64 {
    if score >= n(c, "gold") {
        2
    } else if score >= n(c, "silver") {
        1
    } else {
        0
    }
}
fn level(t: i64) -> &'static str {
    ["Bronce", "Plata", "Oro"][t as usize]
}
fn tenure(m: &V, today: NaiveDate) -> i64 {
    use chrono::Datelike;
    let Some(d) = s(m, "at").get(..10).and_then(|x| day(x).ok()) else {
        return 0;
    };
    ((today.year() - d.year()) as i64 * 12 + today.month() as i64
        - d.month() as i64
        - i64::from(today.day() < d.day()))
    .max(0)
}

// Replay immutable credits in order. Spend the earliest expiring balance first.
#[derive(Default)]
struct Wallet {
    lots: Vec<(i64, String, i64)>,
    debt: i64,
    score: i64,
    version: i64,
    expired: Vec<V>,
}
impl Wallet {
    fn expire(&mut self, t: &str, mid: i64) {
        self.lots.retain(|(id,end,left)|{
 if !end.is_empty()&&end.as_str()<=t{
 self.expired.push(json!({"member":mid,"at":format!("{end} 00:00:00"),"name":"Vencimiento","points":-left,"origin":id,"event":"expiry"}));false
 }else{true}
 })
    }
    fn apply(&mut self, x: &V) {
        self.version = n(x, "id");
        let amount = n(x, "points");
        if x["event"] != "redeem" {
            self.score += amount - n(x, "offset")
        }
        if amount > 0 {
            let paid = amount.min(self.debt);
            self.debt -= paid;
            if amount > paid {
                self.lots
                    .push((self.version, s(x, "expires").into(), amount - paid));
            }
        } else {
            let mut due = -amount;
            let origin = n(x, "origin");
            self.lots
                .sort_by_key(|(id, end, _)| (*id != origin, end.is_empty(), end.clone(), *id));
            for (_, _, left) in &mut self.lots {
                let used = due.min(*left);
                *left -= used;
                due -= used;
                if due == 0 {
                    break;
                }
            }
            self.lots.retain(|l| l.2 > 0);
            self.debt += due;
        }
    }
    fn balance(&self) -> i64 {
        self.lots.iter().map(|l| l.2).sum::<i64>() - self.debt
    }
}
fn wallets(r: &[V], today: NaiveDate) -> HashMap<i64, Wallet> {
    let mut all = HashMap::<i64, Wallet>::new();
    for x in r.iter().rev().filter(|x| x["kind"] == "points") {
        let mid = n(x, "member");
        let wallet = all.entry(mid).or_default();
        wallet.expire(s(x, "at").get(..10).unwrap_or(""), mid);
        wallet.apply(x);
    }
    for (mid, w) in &mut all {
        w.expire(&today.to_string(), *mid)
    }
    all
}
pub fn overview(r: &[V], today: NaiveDate) -> V {
    let c = config(r);
    let mut all = wallets(r, today);
    let mut accounts = json!({});
    let mut expired = vec![];
    for m in rows(r, "member") {
        let mid = n(m, "id");
        let w = all.remove(&mid).unwrap_or_default();
        let t = tier(w.score, &c);
        let next = w
            .lots
            .iter()
            .filter(|l| !l.1.is_empty())
            .map(|l| &l.1)
            .min();
        let amount = w
            .lots
            .iter()
            .filter(|l| Some(&l.1) == next)
            .map(|l| l.2)
            .sum::<i64>();
        accounts[mid.to_string()] = json!({"points":w.balance(),"score":w.score,"rank":t,"level":level(t),"months":tenure(m,today),"code":code(mid),"version":w.version,"next":next,"due":amount});
        expired.extend(w.expired);
    }
    json!({"rules":c,"accounts":accounts,"expired":expired})
}

pub fn manage(r: &[V], op: &str, v: &V, today: NaiveDate, changes: &mut Changes) -> Result<String> {
    let c = config(r);
    let id = n(v, "id");
    if op == "program" {
        let mut a = json!({"id":n(&c,"id"),"enabled":v["enabled"]==true});
        for k in [
            "visit",
            "renew",
            "step",
            "refer",
            "expiry",
            "months",
            "bonus",
            "silver",
            "gold",
            "silver_bonus",
            "gold_bonus",
        ] {
            a[k] = num(
                v,
                k,
                if matches!(k, "silver" | "gold" | "months") {
                    1
                } else {
                    0
                },
                match k {
                    "months" => 600,
                    "expiry" => 3650,
                    _ => 100000000,
                },
            )?
            .into();
        }
        if n(&a, "gold") <= n(&a, "silver") {
            return Err("Oro debe requerir más puntos que Plata".into());
        }
        changes.push(("program", a));
        return Ok("Reglas de fidelización actualizadas".into());
    }
    if op == "reward" {
        if id > 0 {
            find(r, "reward", id)?;
        }
        let name = need(v, "name")?;
        let kind = need(v, "benefit")?;
        let value = match kind {
            "Producto" => {
                find(r, "product", n(v, "value"))?;
                n(v, "value")
            }
            "Descuento" => num(v, "value", 1, 100)?,
            "Días extra" => num(v, "value", 1, 365)?,
            "Entrega manual" => 0,
            _ => return Err("Beneficio inválido".into()),
        };
        changes.push(("reward",json!({"id":id,"name":name,"benefit":kind,"value":value,"cost":num(v,"cost",1,100000000)?,"rank":num(v,"rank",0,2)?,"enabled":v["enabled"]==true,"revision":security::token()})));
        return Ok(format!("Recompensa · {name}"));
    }
    if c["enabled"] != true {
        return Err("El programa está pausado".into());
    }
    let mid = n(v, "member");
    let member = find(r, "member", mid)?;
    if op == "refer" {
        if rows(r, "referral").any(|a| a["member"] == mid)
            || rows(r, "sub").any(|a| subscription_belongs(a, mid))
        {
            return Err("Solo se permite un referido antes de la primera inscripción".into());
        }
        let input = need(v, "code")?;
        let owner = rows(r, "member")
            .find(|m| code(n(m, "id")).eq_ignore_ascii_case(input))
            .ok_or("Código de referido desconocido")?;
        let sponsor = n(owner, "id");
        if sponsor == mid
            || !rows(r, "sub").any(|x| {
                subscription_belongs(x, sponsor)
                    && s(x, "cancel").is_empty()
                    && n(x, "paid") > 0
                    && x["paid"] == x["price"]
            })
        {
            return Err("El referente debe ser otra persona con una membresía pagada".into());
        }
        changes.push((
            "referral",
            json!({"member":mid,"sponsor":sponsor,"name":member["name"],"code":code(sponsor)}),
        ));
        return Ok(format!(
            "Referido · {} por {}",
            s(member, "name"),
            s(owner, "name")
        ));
    }
    let reward = find(r, "reward", id)?;
    let w = wallets(r, today).remove(&mid).unwrap_or_default();
    if reward["enabled"] != true || reward["revision"] != v["revision"] || v["version"] != w.version
    {
        return Err("El saldo o la recompensa cambió. Vuelve a abrir el canje".into());
    }
    let cost = n(reward, "cost");
    if cost > w.balance() || tier(w.score, &c) < n(reward, "rank") {
        return Err("Saldo o categoría insuficiente".into());
    }
    let name = s(reward, "name");
    let value = n(reward, "value");
    let mut debit = json!({"name":name,"member":mid,"points":-cost,"event":"redeem","reward":id,"benefit":reward["benefit"],"value":value});
    match s(reward, "benefit") {
        "Producto" => {
            let p = find(r, "product", value)?;
            let lot = p["lots"]
                .as_array()
                .into_iter()
                .flatten()
                .filter(|l| {
                    n(l, "qty") > 0
                        && (s(l, "expires").is_empty()
                            || s(l, "expires") >= today.to_string().as_str())
                })
                .min_by_key(|l| (s(l, "expires").is_empty(), s(l, "expires")))
                .ok_or("No hay unidades vigentes disponibles")?;
            commerce::stock(
                r,
                &json!({"product":value,"number":lot["number"],"type":"Salida","qty":1,"reason":format!("Canje · {name} · #{mid}")}),
                changes,
                |_, _, _| Err("Operación inválida".into()),
            )?;
        }
        "Descuento" | "Días extra" => {
            let coupon = format!("PG-{}", &security::token()[..8]);
            let pct = reward["benefit"] == "Descuento";
            debit["coupon"] = coupon.clone().into();
            changes.push(("promo",json!({"name":name,"code":coupon,"member":mid,"max":1,"uses":0,"discount_kind":"Porcentaje","discount_value":if pct{value}else{0},"extra":if pct{0}else{value}})));
        }
        _ => (),
    }
    changes.push(("points", debit));
    Ok(format!("Canje · {name} · {}", s(member, "name")))
}

pub fn accrue(r: &[V], op: &str, today: NaiveDate, changes: &mut Changes) {
    if !matches!(
        op,
        "access" | "subscribe" | "pay" | "sale" | "cancel" | "refund"
    ) {
        return;
    }
    let c = config(r);
    let t = today.to_string();
    let expires = if n(&c, "expiry") > 0 {
        (today + Days::new(n(&c, "expiry") as u64)).to_string()
    } else {
        String::new()
    };
    if matches!(op, "cancel" | "refund") {
        let item = &changes[0].1;
        let refund = op == "refund";
        let source = if refund {
            n(item, "refund_of")
        } else {
            n(item, "id")
        };
        let mut reversals = vec![];
        for x in rows(r, "points").filter(|x| {
            x["source"] == source
                && n(x, "points") > 0
                && if refund {
                    x["event"] == "sale"
                } else {
                    matches!(s(x, "event"), "renew" | "tenure" | "refer")
                }
        }) {
            let earned = n(x, "points");
            let mid = n(x, "member");
            let mut undo = earned;
            if refund {
                let previous: i64 = rows(r, "payment")
                    .filter(|a| a["refund_of"] == source)
                    .map(|a| n(a, "amount"))
                    .sum();
                let step = n(x, "step").max(1);
                let net = n(x, "amount") + previous;
                undo = net / step - (net + n(item, "amount")).max(0) / step;
            }
            if undo <= 0 {
                continue;
            }
            let wallet = wallets(r, today).remove(&mid).unwrap_or_default();
            let expired = wallet
                .expired
                .iter()
                .filter(|a| a["origin"] == x["id"])
                .map(|a| -n(a, "points"))
                .sum::<i64>();
            let prior: i64 = rows(r, "points")
                .filter(|a| a["origin"] == x["id"])
                .map(|a| n(a, "offset"))
                .sum();
            let offset = undo.min((expired - prior).max(0));
            reversals.push(("points",json!({"member":mid,"points":offset-undo,"offset":offset,"origin":x["id"],"event":"reverse","name":if refund{"Devolución"}else{"Cancelación de membresía"}})));
        }
        changes.extend(reversals);
        return;
    }
    if c["enabled"] != true {
        return;
    }
    let mut awards = vec![];
    let mut award = |mid: i64, event: &str, label: &str, points: i64, amount: i64| {
        if points > 0 {
            awards.push(("points",json!({"member":mid,"name":label,"points":points,"event":event,"expires":expires,"step":c["step"],"amount":amount})))
        }
    };
    match op {
        "access" => {
            if let Some((_, a)) = changes
                .iter()
                .find(|(k, a)| *k == "access" && a["status"] == "Entrada")
            {
                let mid = n(a, "member");
                if !rows(r, "points").any(|x| {
                    x["member"] == mid && x["event"] == "visit" && s(x, "at").starts_with(&t)
                }) {
                    award(mid, "visit", "Asistencia", n(&c, "visit"), 0)
                }
            }
        }
        "sale" => {
            let p = &changes[0].1;
            let amount = n(p, "amount");
            if n(p, "member") > 0 && n(&c, "step") > 0 {
                award(
                    n(p, "member"),
                    "sale",
                    "Compra",
                    amount / n(&c, "step"),
                    amount,
                )
            }
        }
        _ => {
            let sub = &changes[0].1;
            if n(sub, "price") == 0 || sub["paid"] != sub["price"] {
                return;
            }
            let mid = n(sub, "member");
            let other = rows(r, "sub")
                .filter(|a| {
                    a["member"] == mid
                        && a["id"] != sub["id"]
                        && s(a, "cancel").is_empty()
                        && n(a, "id") < sub["id"].as_i64().unwrap_or(i64::MAX)
                })
                .count();
            if other > 0 {
                let w = wallets(r, today).remove(&mid).unwrap_or_default();
                let extra = match tier(w.score, &c) {
                    2 => n(&c, "gold_bonus"),
                    1 => n(&c, "silver_bonus"),
                    _ => 0,
                };
                award(mid, "renew", "Renovación", n(&c, "renew") + extra, 0);
                if find(r, "member", mid).is_ok_and(|m| tenure(m, today) >= n(&c, "months")) {
                    award(mid, "tenure", "Permanencia", n(&c, "bonus"), 0)
                }
            } else if let Some(link) = rows(r, "referral").find(|a| a["member"] == mid) {
                let sponsor = n(link, "sponsor");
                if !rows(r, "points").any(|a| a["event"] == "refer" && a["referred"] == mid) {
                    award(sponsor, "refer", "Referido", n(&c, "refer"), 0);
                    if let Some((_, a)) = awards.last_mut() {
                        a["referred"] = mid.into()
                    }
                }
            }
        }
    }
    changes.extend(awards);
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn expiry_and_debt() {
        let mut w = Wallet::default();
        w.apply(&json!({"id":1,"points":20,"expires":"2028-01-01"}));
        w.apply(&json!({"id":2,"points":10,"expires":"2027-01-01"}));
        w.apply(&json!({"id":3,"points":-6,"event":"redeem"}));
        w.expire("2027-01-01", 1);
        assert_eq!(w.expired[0]["points"], -4);
        assert_eq!((w.balance(), w.score), (20, 30));
        w.apply(&json!({"id":4,"points":-20,"origin":1,"event":"reverse"}));
        w.apply(&json!({"id":5,"points":-6,"offset":4,"origin":2,"event":"reverse"}));
        assert_eq!((w.balance(), w.score), (-6, 0));
        w.apply(&json!({"id":6,"points":10}));
        assert_eq!(w.balance(), 4);
    }
    #[tokio::test]
    async fn rewards_and_reversals() {
        let mut g = Gym::open(None).await.unwrap();
        macro_rules! run {
            ($op:expr,$v:tt) => {
                g.run($op, json!($v)).await.expect($op)
            };
        }
        run!("setup",{"name":"Admin","password":"credentials","capacity":10});
        let mut c = config(&[]);
        c["enabled"] = true.into();
        g.run("program", c).await.unwrap();
        run!("open",{"opening":0});
        let m = run!("member",{"name":"Maria","doc":"123456"})["target"]
            .as_i64()
            .unwrap();
        let j = run!("member",{"name":"Juan","doc":"987654"})["target"].clone();
        let points = |v: V| {
            v["loyalty"]["accounts"][m.to_string()]["points"]
                .as_i64()
                .unwrap()
        };
        let p = run!("plan",{"name":"Plan","price":100,"days":30,"limit":0})["target"].clone();
        run!("subscribe",{"member":m,"plan":p,"paid":100,"discount":0,"method":"Efectivo"});
        run!("refer",{"member":j,"code":code(m)});
        assert!(g
            .run("refer", json!({"member":j,"code":code(m)}))
            .await
            .is_err());
        let a = run!("subscribe",{"member":j,"plan":p,"paid":50,"discount":0,"method":"Efectivo"});
        let id = a["target"].clone();
        assert_eq!(points(a), 0);
        assert_eq!(
            points(run!("pay",{"id":id,"member":j,"method":"Efectivo","amount":50})),
            100
        );
        assert_eq!(
            points(run!("cancel",{"id":id,"member":j,"reason":"Prueba"})),
            0
        );
        assert_eq!(
            points(
                run!("subscribe",{"member":m,"plan":p,"paid":100,"discount":0,"method":"Efectivo"})
            ),
            50
        );
        let pid = run!("product",{"name":"Agua","price":1500})["target"].clone();
        run!("stock",{"product":pid,"qty":4,"type":"Entrada","reason":"Inicial"});
        let sale = run!("sale",{"member":m,"product":pid,"qty":2,"method":"Efectivo"});
        let payment = sale["target"].clone();
        assert_eq!(points(sale), 53);
        assert_eq!(
            points(
                run!("refund",{"id":payment,"reason":"Prueba","method":"Efectivo","restock":true,"lines":[{"index":0,"qty":1}]})
            ),
            51
        );
        let a = run!("reward",{"name":"Vale","benefit":"Descuento","value":50,"enabled":true,"cost":2,"rank":0});
        let reward = &a["data"]["reward"][0];
        let payload = json!({"member":m,"id":reward["id"],"revision":reward["revision"],"version":a["loyalty"]["accounts"][m.to_string()]["version"]});
        let redeemed = g.run("redeem", payload.clone()).await.unwrap();
        assert!(g.run("redeem", payload).await.is_err());
        let coupon = redeemed["data"]["promo"][0]["code"].clone();
        assert_eq!(points(redeemed), 49);
        let mut order =
            json!({"member":j,"plan":p,"paid":50,"discount":0,"method":"Efectivo","promo":coupon});
        assert!(g.run("subscribe", order.clone()).await.is_err());
        order["member"] = m.into();
        g.run("subscribe", order.clone()).await.unwrap();
        assert!(g.run("subscribe", order).await.is_err());
        let mut state = run!("reward",{"name":"Botella","benefit":"Producto","value":pid,"enabled":true,"cost":1,"rank":0});
        let item = state["data"]["reward"][0].clone();
        for remaining in (0..3).rev() {
            let request = json!({"member":m,"id":item["id"],"revision":item["revision"],"version":state["loyalty"]["accounts"][m.to_string()]["version"]});
            state = g.run("redeem", request).await.unwrap();
            assert_eq!(
                state["data"]["product"][0]["lots"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|lot| n(lot, "qty"))
                    .sum::<i64>(),
                remaining
            );
        }
        let request = json!({"member":m,"id":item["id"],"revision":item["revision"],"version":state["loyalty"]["accounts"][m.to_string()]["version"]});
        assert!(g.run("redeem", request).await.is_err());
    }
}
