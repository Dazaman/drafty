"""Transfer points must be measured in the FPL event when the move takes effect."""
import unittest
from pathlib import Path

import duckdb
from jinja2 import Template


class TransferScoringTests(unittest.TestCase):
    def test_effective_gameweek_and_missing_scores(self):
        con = duckdb.connect(':memory:')
        con.execute('create table transactions (entry integer, event integer, element_in integer, element_out integer, result varchar, kind varchar, id integer)')
        con.execute("insert into transactions values (1,16,52,591,'a','w',1), (1,16,52,591,'r','w',2), (1,17,52,591,'a','w',3)")
        con.execute('create table gw_live (gw integer, id integer, total_points integer)')
        con.execute('insert into gw_live values (16,52,15), (16,591,2), (17,52,1), (17,591,9)')
        con.execute('create table elements (id integer, web_name varchar)')
        con.execute("insert into elements values (52,'Alysson'), (591,'Enciso')")
        con.execute('create table league_entries (entry_id integer, entry_name varchar)')
        con.execute("insert into league_entries values (1,'Danial FC')")
        template=Template((Path(__file__).parents[1]/'drafty/sql/calc_blunders.sql').read_text())
        result=con.execute(template.render(gw=16)).fetchall()
        self.assertEqual(len(result),1)
        self.assertEqual(result[0],('Danial FC','w',16,16,'Alysson',15,'Enciso',2,13))
        con.execute('delete from gw_live where gw=16 and id=591')
        pending=con.execute(template.render(gw=16)).fetchone()
        self.assertEqual(pending[3],16)
        self.assertIsNone(pending[-1])
        con.close()


if __name__ == '__main__':
    unittest.main()
