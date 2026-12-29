use super::*;
use std::collections::{HashMap, HashSet};

type Changes<'a> = Vec<(&'a str, V)>;

// Keep old stock as one opening lot, without rewriting historical transactions.
pub fn prepare(r: &mut [V], today: &str) {
    let mut returned = HashMap::new();
    let mut reversed = HashSet::new();
    for pay in rows(r, "payment") {
        if n(pay, "refund_of") > 0 {
            for line in pay["lines"].as_array().into_iter().flatten() {
                *returned
                    .entry((n(pay, "refund_of"), n(line, "index")))
                    .or_insert(0i64) += n(line, "qty");
            }
        }
        if n(pay, "reversal_of") > 0 {
            reversed.insert(n(pay, "reversal_of"));
        }
    }
    for item in r {
        if item["kind"] == "product" {
            if !item["lots"].is_array() {
                item["lots"] = if n(item, "qty") > 0 {
                    json!([{"number":0,"lot":"Inicial","qty":item["qty"],"expires":item["expires"],"cost":n(item,"cost").clamp(0,1000000000),"supplier":item["supplier"]}])
                } else {
                    json!([])
                };
            }
            item["available"] = item["lots"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|b| sellable(b, today))
                .map(|b| n(b, "qty"))
                .sum::<i64>()
                .into();
        } else if item["kind"] == "payment" {
            let id = n(item, "id");
            item["reversed"] = reversed.contains(&id).into();
            if n(item, "refund_of") == 0 {
                for (idx, line) in item["lines"]
                    .as_array_mut()
                    .into_iter()
                    .flatten()
                    .enumerate()
                {
                    line["returned"] = returned
                        .get(&(id, idx as i64))
                        .copied()
                        .unwrap_or_default()
                        .into();
                }
            }
        }
    }
}
fn sellable(b: &V, today: &str) -> bool {
    s(b, "expires").is_empty() || s(b, "expires") >= today
}
fn adjust(p: &mut V, lot: &V, qty: i64, reason: &str, changes: &mut Changes) -> Result<()> {
    let total = n(p, "qty") + qty;
    if !(0..=100000000).contains(&total) {
        return Err("Cantidad de inventario fuera de rango".into());
    }
    let lots = p["lots"].as_array_mut().unwrap();
    if let Some(b) = lots.iter_mut().find(|b| b["number"] == lot["number"]) {
        let after = n(b, "qty") + qty;
        if after < 0 {
            return Err("Saldo insuficiente en el lote".into());
        }
        b["qty"] = after.into();
    } else {
        if qty < 0 {
            return Err("Lote inexistente".into());
        }
        let mut b = lot.clone();
        b["qty"] = qty.into();
        lots.push(b);
    }
    lots.retain(|b| n(b, "qty") > 0);
    p["qty"] = total.into();
    changes.push(("stock",json!({"product":p["id"],"name":p["name"],"qty":qty,"lot":lot["lot"],"cost":lot["cost"],"expires":lot["expires"],"supplier":lot["supplier"],"reason":reason})));
    Ok(())
}

pub fn stock(
    r: &[V],
    v: &V,
    changes: &mut Changes,
    payment: impl Fn(i64, &str, &str) -> Result<V>,
) -> Result<String> {
    let mut p = find(r, "product", n(v, "product"))?.clone();
    let qty = num(v, "qty", 1, 100000)?;
    let reason = need(v, "reason")?;
    let title = format!("Inventario · {} · {reason}", s(&p, "name"));
    if v["type"] == "Salida" {
        let number = num(v, "number", 0, i64::MAX)?;
        let lot = p["lots"]
            .as_array()
            .unwrap()
            .iter()
            .find(|b| b["number"] == number)
            .ok_or("Selecciona un lote")?
            .clone();
        adjust(&mut p, &lot, -qty, reason, changes)?;
    } else {
        if v["type"] != "Entrada" {
            return Err("Movimiento inválido".into());
        }
        let number = n(&p, "sequence") + 1;
        p["sequence"] = number.into();
        let expires = if v["expires"].is_null() {
            s(&p, "expires")
        } else {
            s(v, "expires")
        };
        if !expires.is_empty() {
            day(expires)?;
        }
        let cost = if v["cost"].is_null() {
            n(&p, "cost").clamp(0, 1000000000)
        } else {
            num(v, "cost", 0, 1000000000)?
        };
        let supplier = if n(v, "supplier_id") > 0 {
            s(find(r, "supplier", n(v, "supplier_id"))?, "name")
        } else {
            find(r, "supplier", n(&p, "supplier_id"))
                .map(|x| s(x, "name"))
                .unwrap_or(s(&p, "supplier"))
        };
        let code = if s(v, "lot").is_empty() {
            format!("L-{number}")
        } else {
            s(v, "lot").to_owned()
        };
        let lot =
            json!({"number":number,"lot":code,"cost":cost,"expires":expires,"supplier":supplier});
        if !s(v, "method").is_empty() {
            if cost == 0 {
                return Err("Indica el costo de compra".into());
            }
            let mut pay = payment(
                -qty * cost,
                "Compras",
                &format!("Compra · {} · {code}", s(&p, "name")),
            )?;
            pay["supplier"] = supplier.into();
            pay["qty"] = qty.into();
            changes.push(("payment", pay));
        }
        adjust(&mut p, &lot, qty, reason, changes)?;
        p["cost"] = cost.into();
    }
    changes.push(("product", p));
    Ok(title)
}

pub fn trade(
    r: &[V],
    v: &V,
    today: &str,
    refund: bool,
    mut pay: V,
    changes: &mut Changes,
) -> Result<String> {
    let original = if refund {
        let original = find(r, "payment", num(v, "id", 1, i64::MAX)?)?;
        if original["category"] != "Ventas"
            || !original["lines"].is_array()
            || n(original, "refund_of") != 0
        {
            return Err("Comprobante sin detalle de venta válido".into());
        }
        pay["refund_of"] = original["id"].clone();
        pay["member"] = original["member"].clone();
        pay["reason"] = need(v, "reason")?.into();
        pay["restock"] = v["restock"]
            .as_bool()
            .ok_or("Indica el destino de las unidades")?
            .into();
        Some(original)
    } else {
        if n(v, "member") != 0 {
            find(r, "member", n(v, "member"))?;
        }
        None
    };
    let single = vec![v.clone()];
    let cart = if !refund && v["lines"].is_null() {
        &single
    } else {
        v["lines"].as_array().ok_or("Carrito inválido")?
    };
    if cart.is_empty() || cart.len() > 100 {
        return Err("Selecciona entre 1 y 100 líneas".into());
    }
    let mut products = std::collections::BTreeMap::new();
    let mut seen = HashSet::new();
    let mut detail = Vec::new();
    let mut total_qty = 0;
    for row in cart {
        let qty = num(row, "qty", 1, 100000)?;
        total_qty += qty;
        if total_qty > 100000 {
            return Err("Máximo 100.000 unidades por comprobante".into());
        }
        if let Some(source) = original {
            let idx = num(row, "index", 0, 99999)?;
            let line = &source["lines"][idx as usize];
            if !seen.insert(idx) || qty > n(line, "qty") - n(line, "returned") {
                return Err("Cantidad ya devuelta o superior a la venta".into());
            }
            let mut copy = line.clone();
            copy["qty"] = qty.into();
            copy["index"] = idx.into();
            if pay["restock"] == true {
                let id = n(line, "product");
                let p = products
                    .entry(id)
                    .or_insert(find(r, "product", id)?.clone());
                adjust(
                    p,
                    &line["batch"],
                    qty,
                    &format!("Devolución #{}", n(source, "id")),
                    changes,
                )?;
            }
            detail.push(copy);
        } else {
            let id = num(row, "product", 1, i64::MAX)?;
            if !seen.insert(id) {
                return Err("Producto repetido en el carrito".into());
            }
            let mut p = find(r, "product", id)?.clone();
            if !row["price"].is_null() && row["price"] != p["price"] {
                return Err("Cambió el precio. Vuelve a abrir la venta".into());
            }
            let price = num(&p, "price", 1, 1000000000)?;
            let mut lots = p["lots"].as_array().unwrap().clone();
            lots.sort_by(|a, b| {
                (s(a, "expires").is_empty(), s(a, "expires"))
                    .cmp(&(s(b, "expires").is_empty(), s(b, "expires")))
            });
            let mut left = qty;
            for lot in lots.iter().filter(|lot| sellable(lot, today)) {
                let take = left.min(n(lot, "qty"));
                adjust(&mut p, lot, -take, "Venta", changes)?;
                detail.push(
                    json!({"product":id,"name":p["name"],"batch":lot,"price":price,"qty":take}),
                );
                left -= take;
                if left == 0 {
                    break;
                }
            }
            if left != 0 {
                return Err(format!(
                    "Existencias vigentes insuficientes para {}",
                    s(&p, "name")
                ));
            }
            products.insert(id, p);
        }
    }
    if !refund && detail.len() > 100 {
        return Err("Divide la venta en comprobantes de hasta 100 lotes".into());
    }
    let sign = if refund { -1 } else { 1 };
    let amount = detail
        .iter()
        .map(|l| n(l, "qty") * n(l, "price"))
        .sum::<i64>()
        * sign;
    let cost = if refund && pay["restock"] == false {
        0
    } else {
        detail
            .iter()
            .map(|l| n(l, "qty") * n(&l["batch"], "cost"))
            .sum::<i64>()
            * sign
    };
    let label = if refund {
        format!("Devolución #{}", n(v, "id"))
    } else if cart.len() == 1 {
        s(&detail[0], "name").to_owned()
    } else {
        format!("Venta · {} productos", cart.len())
    };
    if !refund && pay["method"] == "Efectivo" {
        let received = if v["received"].is_null() {
            amount
        } else {
            num(v, "received", amount, 1000000000000000)
                .map_err(|_| "El efectivo recibido debe cubrir el total")?
        };
        pay["received"] = received.into();
        pay["change"] = (received - amount).into();
    }
    pay["name"] = json!(label);
    pay["amount"] = amount.into();
    pay["cost"] = cost.into();
    pay["lines"] = detail.into();
    pay["qty"] = (sign * total_qty).into();
    changes.insert(0, ("payment", pay));
    for p in products.into_values() {
        changes.push(("product", p));
    }
    Ok(format!("{label} · {amount}"))
}

pub fn finance(r: &[V], month: &str) -> V {
    let (
        mut sales,
        mut costs,
        mut expenses,
        mut other,
        mut memberships,
        mut purchases,
        mut unknown,
    ) = (0, 0, 0, 0, 0, 0, 0);
    for p in rows(r, "payment").filter(|p| s(p, "at").starts_with(month)) {
        let a = n(p, "amount");
        match s(p, "category") {
            "Ventas" => {
                sales += a;
                costs += n(p, "cost");
                if !p["cost"].is_i64() {
                    unknown += 1;
                }
            }
            "Gastos" => expenses -= a,
            "Compras" => purchases -= a,
            "Membresías" => memberships += a,
            _ => other += a,
        }
    }
    let profit = sales - costs + memberships + other - expenses;
    json!({"sales":sales,"costs":costs,"expenses":expenses,"purchases":purchases,"margin":sales-costs,"profit":profit,"unknown":unknown,"other":other,"memberships":memberships,"flow":profit+costs-purchases})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn cart_lots_and_refunds() {
        let mut g = Gym::open(None).await.unwrap();
        macro_rules! run {
            ($op:expr,$v:tt) => {
                g.run($op, json!($v)).await.unwrap()
            };
        }
        run!("setup",{"name":"A","password":"credentials","capacity":80});
        let a = run!("product",{"name":"A","price":100})["target"].clone();
        let b = run!("product",{"name":"B","price":80})["target"].clone();
        let purchase = json!({"product":a,"type":"Entrada","qty":3,"cost":60,"reason":"Compra","method":"Efectivo"});
        assert!(g.run("stock", purchase.clone()).await.is_err());
        run!("open",{"opening":500});
        g.run("stock", purchase).await.unwrap();
        run!("stock",{"product":a,"type":"Entrada","qty":1,"cost":30,"expires":"2090-01-01","reason":"Inicial"});
        run!("stock",{"product":a,"type":"Entrada","qty":5,"cost":10,"expires":"2000-01-01","reason":"Inicial"});
        let sale =
            json!({"lines":[{"product":a,"qty":2},{"product":b,"qty":1}],"method":"Efectivo"});
        assert!(g.run("sale", sale.clone()).await.is_err());
        let before = run!("read", {});
        assert_eq!(
            find(
                before["data"]["product"].as_array().unwrap(),
                "product",
                a.as_i64().unwrap()
            )
            .unwrap()["available"],
            4
        );
        assert_eq!(before["data"]["payment"].as_array().unwrap().len(), 1);
        run!("stock",{"product":b,"type":"Entrada","qty":1,"cost":40,"reason":"Inicial"});
        let sold = g.run("sale", sale).await.unwrap();
        let receipt = &sold["data"]["payment"][0];
        assert_eq!(receipt["lines"][0]["batch"]["cost"], 30);
        assert_eq!(receipt["amount"], 280);
        assert_eq!(sold["finance"]["profit"], 150);
        assert_eq!(sold["finance"]["flow"], 100);
        let id = &receipt["id"];
        run!("product",{"id":a,"name":"A","price":999,"cost":300});
        let refund = json!({"id":id,"lines":[{"index":0,"qty":1}],"method":"Tarjeta","reason":"Cambio","restock":true});
        let res = g.run("refund", refund.clone()).await.unwrap();
        assert_eq!(res["finance"]["profit"], 80);
        assert_eq!(res["data"]["payment"][0]["method"], "Efectivo");
        assert_eq!(
            find(
                res["data"]["product"].as_array().unwrap(),
                "product",
                a.as_i64().unwrap()
            )
            .unwrap()["available"],
            3
        );
        assert!(g.run("refund", refund.clone()).await.is_err());
        let x = run!("refund",{"id":id,"lines":[{"index":1,"qty":1},{"index":2,"qty":1}],"method":"Efectivo","reason":"Daño","restock":false});
        assert_eq!(x["finance"]["profit"], -100);
        let closed = run!("close",{"actual":320});
        assert_eq!(closed["data"]["shift"][0]["expected"], 320);
        assert!(g.run("refund", refund).await.is_err());
    }
    #[tokio::test]
    async fn reversal_across_shifts() {
        let mut g = Gym::open(None).await.unwrap();
        g.run(
            "setup",
            json!({"name":"A","password":"credentials","capacity":80}),
        )
        .await
        .unwrap();
        g.run("open", json!({"opening":200})).await.unwrap();
        let out = g
            .run(
                "movement",
                json!({"name":"Gasto","type":"Egreso","amount":100,"method":"Efectivo"}),
            )
            .await
            .unwrap();
        let request = json!({"id":out["target"],"reason":"Error"});
        g.run("close", json!({"actual":100})).await.unwrap();
        assert!(g.run("reverse", request.clone()).await.is_err());
        g.run("open", json!({"opening":0})).await.unwrap();
        let res = g.run("reverse", request.clone()).await.unwrap();
        assert_eq!(res["finance"]["expenses"], 0);
        assert!(g.run("reverse", request).await.is_err());
        let closed = g.run("close", json!({"actual":100})).await.unwrap();
        assert_eq!(closed["data"]["shift"][0]["expected"], 100);
        assert_eq!(closed["data"]["shift"][1]["expected"], 100);
    }
}
