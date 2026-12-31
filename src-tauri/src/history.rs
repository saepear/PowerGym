use super::*;
use chrono::Datelike;
use sqlx::{QueryBuilder, Sqlite};

// Only these field names may enter SQL expressions. All values are bound.
fn field(k: &str) -> String {
    format!("json_extract(data,'$.{k}')")
}
fn folded(k: &str) -> String {
    let mut exp = format!("lower(cast({} as text))", field(k));
    for (a, b) in "áéíóúñüÁÉÍÓÚÑÜ".chars().zip("aeiounuaeiounu".chars()) {
        exp = format!("replace({exp},'{a}','{b}')");
    }
    exp
}
fn conditions<'a>(q: &mut QueryBuilder<'a, Sqlite>, v: &'a V, columns: &[&str]) {
    if n(v, "member") > 0 {
        q.push(" AND json_extract(data,'$.member')=")
            .push_bind(n(v, "member"));
    }
    if n(v, "until") > 0 {
        q.push(" AND id<=").push_bind(n(v, "until"));
    }
    if !s(v, "from").is_empty() {
        q.push(" AND json_extract(data,'$.at')>=")
            .push_bind(s(v, "from"));
    }
    if !s(v, "to").is_empty() {
        q.push(" AND json_extract(data,'$.at')<=")
            .push_bind(format!("{} 23:59:59", s(v, "to")));
    }
    for k in columns {
        let val = s(&v["conditions"], k);
        if !val.is_empty() {
            q.push(format!(" AND cast({} as text)=", field(k)))
                .push_bind(val);
        }
    }
    if !s(v, "q").is_empty() {
        q.push(" AND (");
        for (i, k) in columns.iter().enumerate() {
            if i > 0 {
                q.push(" OR ");
            }
            q.push(format!("instr({},", folded(k)))
                .push_bind(s(v, "q"))
                .push(")>0");
        }
        q.push(")");
    }
}
pub async fn page(db: &mut SqliteConnection, uid: i64, v: &V) -> Result<V> {
    let role:Option<String>=sqlx::query_scalar("SELECT json_extract(data,'$.role') FROM records WHERE id=? AND kind='user' AND NOT coalesce(json_extract(data,'$.disabled'),0)").bind(uid).fetch_optional(&mut *db).await.map_err(err)?;
    let kind = s(v, "kind");
    let columns: &[&str] = match (kind, role.as_deref()) {
        ("audit", Some("Administrador")) => &["at", "actor", "name", "target"],
        ("access", Some("Administrador" | "Recepción")) if n(v, "member") > 0 => {
            &["at", "status", "reason"]
        }
        ("access", Some("Administrador" | "Recepción")) => {
            &["at", "name", "status", "reason", "source", "note"]
        }
        _ => return Err("Acceso restringido".into()),
    };
    let limit = num(v, "limit", 1, 500)?;
    let offset = num(v, "offset", 0, i64::MAX)?;
    let mut query =
        QueryBuilder::new("SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE kind=");
    query.push_bind(kind);
    conditions(&mut query, v, columns);
    query.push(" ORDER BY ");
    if let Some(k) = columns.iter().find(|k| **k == s(v, "sort")) {
        query.push(field(k)).push(if v["desc"] == true {
            " COLLATE NOCASE DESC, "
        } else {
            " COLLATE NOCASE ASC, "
        });
    }
    query
        .push("id DESC LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);
    let items = query
        .build_query_scalar::<String>()
        .fetch_all(&mut *db)
        .await
        .map_err(err)?
        .iter()
        .map(|a| serde_json::from_str::<V>(a).map_err(err))
        .collect::<Result<Vec<_>>>()?;
    if v["batch"] == true {
        return Ok(json!({"items":items}));
    }
    let mut count =
        QueryBuilder::new("SELECT count(*),coalesce(max(id),0) FROM records WHERE kind=");
    count.push_bind(kind);
    conditions(&mut count, v, columns);
    let (total, until): (i64, i64) = count
        .build_query_as()
        .fetch_one(&mut *db)
        .await
        .map_err(err)?;
    let mut facets = json!({});
    if v["expanded"] == true {
        for k in ["actor", "source", "status"]
            .iter()
            .filter(|k| columns.contains(k))
        {
            let mut f = QueryBuilder::new(format!(
                "SELECT DISTINCT {} FROM records WHERE kind=",
                field(k)
            ));
            f.push_bind(kind);
            if n(v, "member") > 0 {
                f.push(" AND json_extract(data,'$.member')=")
                    .push_bind(n(v, "member"));
            }
            facets[k] = json!(f
                .build_query_scalar::<Option<String>>()
                .fetch_all(&mut *db)
                .await
                .map_err(err)?
                .into_iter()
                .flatten()
                .collect::<Vec<_>>());
        }
    }
    Ok(json!({"items":items,"total":total,"until":until,"facets":facets}))
}

// A covering index supplies hourly counts without decoding the event payloads.
pub async fn stats(db: &mut SqliteConnection, today: NaiveDate) -> Result<V> {
    let mut heat = [[0i64; 24]; 7];
    let mut hours = [[0i64; 12]; 3];
    let mut counts = json!({});
    let mut daily = json!({});
    for (status,total) in sqlx::query_as::<_,(String,i64)>("SELECT json_extract(data,'$.status'),count(*) FROM records WHERE kind='access' AND json_extract(data,'$.at')>=? AND json_extract(data,'$.at')<? GROUP BY 1").bind(today.to_string()).bind((today+Days::new(1)).to_string()).fetch_all(&mut *db).await.map_err(err)?{
        daily[status]=total.into();
    }
    let first = today.with_day(1).unwrap();
    let week = today - Days::new(6);
    let rows=sqlx::query_as::<_,(String,i64,i64)>("SELECT substr(json_extract(data,'$.at'),1,13),json_extract(data,'$.member'),count(*) FROM records INDEXED BY attendance_hour WHERE kind='access' AND json_extract(data,'$.status')='Entrada' AND substr(json_extract(data,'$.at'),1,13)>=? GROUP BY 1,2").bind(first.min(week).to_string()).fetch_all(db).await.map_err(err)?;
    for (stamp, mid, num) in rows {
        let (Some(d), Some(h)) = (
            stamp.get(..10).and_then(|d| day(d).ok()),
            stamp.get(11..).and_then(|h| h.parse::<usize>().ok()),
        ) else {
            continue;
        };
        if h >= 24 || d > today {
            continue;
        }
        if d == today {
            hours[0][h / 2] += num
        }
        if d >= week {
            hours[1][h / 2] += num
        }
        if d >= first {
            hours[2][h / 2] += num;
            heat[d.weekday().num_days_from_monday() as usize][h] += num;
            let key = mid.to_string();
            counts[&key] = (n(&counts, &key) + num).into();
        }
    }
    Ok(json!({"daily":daily,"heat":heat,"hours":hours,"counts":counts}))
}
