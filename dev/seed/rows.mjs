/* Collects rows per table and writes them in bulk. */
export class Rows {
  #tables = new Map();

  add(table, row) {
    if (!this.#tables.has(table)) this.#tables.set(table, []);
    this.#tables.get(table).push(row);
    return row;
  }

  get(table) {
    return this.#tables.get(table) ?? [];
  }

  replace(table, rows) {
    this.#tables.set(table, rows);
  }

  /** Writes and forgets `tables`, in this order. */
  async write(db, tables) {
    for (const table of tables) {
      // Rows naming the same columns share a statement; a column left out
      // gets its default, which NULL would not.
      const byColumns = Map.groupBy(this.get(table), (row) =>
        Object.keys(row).sort().join(),
      );
      for (const rows of byColumns.values()) {
        const columns = Object.keys(rows[0]).join(', ');
        await db.query(
          `INSERT INTO ${table} (${columns})
           SELECT ${columns} FROM json_populate_recordset(NULL::${table}, $1)`,
          [JSON.stringify(rows)],
        );
      }
      this.#tables.delete(table);
    }
  }

  get left() {
    return [...this.#tables.keys()];
  }
}
