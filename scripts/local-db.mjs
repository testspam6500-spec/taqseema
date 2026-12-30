// Local preview uses the same SQL and Worker as production, with Node's built-in SQLite.
import { DatabaseSync } from "node:sqlite";
import { readdirSync,readFileSync } from "node:fs";
export function localDb(file=":memory:") {
  const db=new DatabaseSync(file);
  db.exec("CREATE TABLE IF NOT EXISTS _local_migrations (file TEXT PRIMARY KEY)");
  for(const f of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort()){
    if(!db.prepare("SELECT * FROM _local_migrations WHERE file=?").get(f)) {
      db.exec("BEGIN");
      db.exec(readFileSync("drizzle/"+f,"utf8"));
      db.prepare("INSERT INTO _local_migrations VALUES(?)").run(f);
      db.exec("COMMIT");
    }
  }
  function prepare(sql,args=[]) {
    return {
      bind(...values){return prepare(sql,values)},
      run(){const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)},results:[]}},
      raw(){const s=db.prepare(sql);s.setReturnArrays(true);return s.all(...args)},
      all(){return {success:true,results:db.prepare(sql).all(...args)}}
    };
  }
  return {prepare,batch(list) {
    db.exec("BEGIN");
    try {const results=list.map(q=>q.all());db.exec("COMMIT");return results}
    catch(e){db.exec("ROLLBACK");throw e}
  }};
}
