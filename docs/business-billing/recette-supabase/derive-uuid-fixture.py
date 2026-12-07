#!/usr/bin/env python3
"""Derive a generic UUID/EUR fixture from the already-public TND recipe only."""
from pathlib import Path
import sys

REPLACEMENTS = [
 ('dalil_boutique_customer_orders','sample_boutique_customer_requests'),
 ('professional_profile_access','sample_profile_access'),
 ('entreprise_id','profile_id'),('public.entreprise','public.sample_profiles'),
 ('dalil_','sample_'),("'tn'","'fr'"),('Brand: tn','Brand: fr'),('TND','EUR'),
 ('scope_id text','scope_id uuid'),('p_scope text','p_scope uuid'),
 ('scope text DEFAULT','scope uuid DEFAULT'),
 ('uuid,uuid,text,text,jsonb','uuid,uuid,uuid,text,jsonb'),
 ('id text PRIMARY KEY','id uuid PRIMARY KEY'),('profile_id text','profile_id uuid'),
 ('id text NOT NULL','id uuid NOT NULL'),('::numeric*1000','::numeric*100'),
 ('22.5*1000','22.5*100'),('20*1000','20*100'),
 (r"p !~ '^[0-9]+(\.[0-9]{1,3})?$'",r"p !~ '^[0-9]+(\.[0-9]{1,2})?$'"),
 (' AND deleted_at IS NULL',' '),('merchant_removed_at timestamptz ,deleted_at timestamptz);','merchant_removed_at timestamptz );'),
]

def derive(s):
 for old,new in REPLACEMENTS: s=s.replace(old,new)
 return s

if __name__=='__main__':
 src,dest=map(Path,sys.argv[1:]);dest.mkdir(parents=True,exist_ok=True)
 for name in ('00_fixture.sql','10_candidate.sql','20_tests.sql'):
  (dest/name).write_text(derive((src/name).read_text()),encoding='utf-8')
