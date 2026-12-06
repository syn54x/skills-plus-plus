from imports.run import run_import


def test_one_import_stores_each_row_once(tmp_path):
    path = tmp_path / "rows.csv"
    path.write_text("id,name\n1,ada\n2,grace\n")
    store = []
    run_import(str(path), store)
    assert [row["id"] for row in store] == ["1", "2"]
