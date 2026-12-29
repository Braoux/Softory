-- Synthetic PostgreSQL preparation contract. No authentication of a real caller,
-- external calls, real grants, or operational activation. All effect paths stop
-- at a local intent row. Apply in the disposable private cluster only.
CREATE SCHEMA storage_contract_fixture;
CREATE TABLE storage_contract_fixture.scope_state (
  scope text PRIMARY KEY,
  generation integer NOT NULL CHECK (generation > 0),
  cap integer NOT NULL CHECK (cap > 0),
  active boolean NOT NULL DEFAULT true,
  quarantined boolean NOT NULL DEFAULT false,
  CHECK (active <> quarantined),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved BETWEEN 0 AND cap),
  spent integer NOT NULL DEFAULT 0 CHECK (spent BETWEEN 0 AND cap - reserved),
  emitter text NOT NULL DEFAULT 'fixture-emitter',
  closure_generation integer,
  closure_proof text,
  closure_observer text,
  CHECK ((closure_generation IS NULL AND closure_proof IS NULL AND closure_observer IS NULL) OR
         (NOT active AND closure_generation IS NOT NULL AND closure_generation = generation
          AND closure_proof IS NOT NULL AND closure_observer IS NOT NULL))
);
CREATE TABLE storage_contract_fixture.grant_state (
  grant_id text PRIMARY KEY,
  scope text NOT NULL REFERENCES storage_contract_fixture.scope_state(scope),
  actor text NOT NULL,
  capability text NOT NULL,
  generation integer NOT NULL,
  active boolean NOT NULL
);
CREATE TABLE storage_contract_fixture.intent (
  scope text NOT NULL REFERENCES storage_contract_fixture.scope_state(scope),
  actor text NOT NULL,
  request_key text NOT NULL,
  digest text NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  prepared_generation integer NOT NULL,
  state text NOT NULL CHECK (state IN ('prepared', 'unknown', 'refused-before-departure', 'reconciled')),
  observation_id text,
  observation_actor text,
  outcome text,
  actual integer,
  CHECK ((state = 'reconciled' AND observation_id IS NOT NULL AND observation_actor IS NOT NULL AND outcome IS NOT NULL AND
          outcome IN ('applied', 'known-no-effect') AND actual IS NOT NULL AND actual BETWEEN 0 AND units AND
          (outcome <> 'known-no-effect' OR actual = 0)) OR
         (state <> 'reconciled' AND observation_id IS NULL AND observation_actor IS NULL AND outcome IS NULL AND actual IS NULL)),
  PRIMARY KEY (scope, actor, request_key),
  UNIQUE (scope, observation_id)
);
-- Durable declaration marker, not a transport queue or an observed effect.
-- New declaration path writes this row and intent state atomically.
CREATE TABLE storage_contract_fixture.local_outbox (
  scope text NOT NULL,
  actor text NOT NULL,
  request_key text NOT NULL,
  digest text NOT NULL,
  declared_generation integer NOT NULL CHECK (declared_generation > 0),
  emitter text NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  state text NOT NULL CHECK (state IN ('declared', 'reconciled')),
  PRIMARY KEY (scope, actor, request_key),
  FOREIGN KEY (scope, actor, request_key) REFERENCES storage_contract_fixture.intent(scope, actor, request_key)
);
-- The capability/command type is fixed by this entry point. Production must
-- source actor and generation through authority, not accept an agent assertion.
-- Grant or generation changes must serialize against the same scope lock.
CREATE FUNCTION storage_contract_fixture.prepare(
  p_scope text, p_actor text, p_grant text, p_generation integer,
  p_request_key text, p_digest text, p_units integer
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
  seen storage_contract_fixture.intent%ROWTYPE;
BEGIN
  IF p_scope IS NULL OR p_actor IS NULL OR p_grant IS NULL OR p_generation IS NULL
     OR p_request_key IS NULL OR p_request_key !~ '^[a-z0-9-]{1,48}$'
     OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$'
     OR p_units IS NULL OR p_units <= 0 THEN
    RETURN 'denied-input';
  END IF;

  SELECT * INTO authority FROM storage_contract_fixture.scope_state
    WHERE scope = p_scope FOR UPDATE;
  IF NOT FOUND OR NOT authority.active OR authority.quarantined OR authority.generation <> p_generation OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id = p_grant AND scope = p_scope AND actor = p_actor
      AND capability = 'fixture.reserve' AND generation = authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;

  -- Never read or return a prior receipt until current authority was checked.
  SELECT * INTO seen FROM storage_contract_fixture.intent
    WHERE scope = p_scope AND actor = p_actor AND request_key = p_request_key;
  IF FOUND THEN
    IF seen.digest <> p_digest OR seen.units <> p_units THEN RETURN 'denied-idempotency'; END IF;
    RETURN 'duplicate-' || seen.state;
  END IF;

  IF p_units > authority.cap - authority.reserved - authority.spent THEN RETURN 'denied-budget'; END IF;
  UPDATE storage_contract_fixture.scope_state SET reserved = reserved + p_units WHERE scope = p_scope;
  INSERT INTO storage_contract_fixture.intent (scope, actor, request_key, digest, units, prepared_generation, state)
    VALUES (p_scope, p_actor, p_request_key, p_digest, p_units, authority.generation, 'prepared');
  RETURN 'prepared';
END $$;

INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES
  ('project-a', 4, 100), ('project-b', 9, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('grant-a', 'project-a', 'actor-fixture', 'fixture.reserve', 4, true),
  ('grant-revoked', 'project-a', 'actor-fixture', 'fixture.reserve', 4, false),
  ('grant-b', 'project-b', 'actor-fixture', 'fixture.reserve', 9, true),
  ('grant-read', 'project-a', 'actor-fixture', 'fixture.read', 4, true);

DO $$
DECLARE
  digest_a text := repeat('a', 64);
  digest_b text := repeat('b', 64);
BEGIN
  IF storage_contract_fixture.prepare('project-a','actor-fixture',NULL,4,'req',digest_a,60) <> 'denied-input'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','absent',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-revoked',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-b',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-read',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','other-actor','grant-a',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',3,'req',digest_a,60) <> 'denied-authority'
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.intent)
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.scope_state WHERE reserved <> 0) THEN
    RAISE EXCEPTION 'fixture authority or denial invariant failed';
  END IF;
  IF storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_a,60) <> 'prepared' THEN
    RAISE EXCEPTION 'fixture authorization failed';
  END IF;
  IF storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_a,60) <> 'duplicate-prepared'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_b,60) <> 'denied-idempotency'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_a,61) <> 'denied-idempotency'
     OR (SELECT count(*) FROM storage_contract_fixture.intent WHERE scope='project-a') <> 1
     OR (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-a') <> 60 THEN
    RAISE EXCEPTION 'fixture same-scope idempotency failed';
  END IF;
  IF storage_contract_fixture.prepare('project-b','actor-fixture','grant-b',9,'req',digest_b,20) <> 'prepared' THEN
    RAISE EXCEPTION 'fixture idempotency leaked across scopes';
  END IF;
  -- Separate the mutating call from its observation: a single SQL expression
  -- need not evaluate that function before a sibling SELECT or refresh its snapshot.
  IF (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-b') <> 20
     OR (SELECT count(*) FROM storage_contract_fixture.intent WHERE scope='project-b') <> 1
     OR (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-a') <> 60 THEN
    RAISE EXCEPTION 'fixture independent scope balance was not persisted';
  END IF;

  -- Mark local ambiguity, never perform an external call or release a hold.
  UPDATE storage_contract_fixture.intent SET state='unknown' WHERE scope='project-a' AND request_key='req';
  IF storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_a,60) <> 'duplicate-unknown'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req-new',digest_a,41) <> 'denied-budget'
     OR (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-a') <> 60 THEN
    RAISE EXCEPTION 'fixture unknown outcome released or replayed';
  END IF;

  UPDATE storage_contract_fixture.scope_state SET generation=5 WHERE scope='project-a';
  IF storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',5,'req',digest_a,60) <> 'denied-authority' THEN
    RAISE EXCEPTION 'fixture old grant generation was accepted as current';
  END IF;
  UPDATE storage_contract_fixture.grant_state SET active=false WHERE grant_id='grant-a';
  IF storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',4,'req',digest_a,60) <> 'denied-authority'
     OR storage_contract_fixture.prepare('project-a','actor-fixture','grant-a',5,'req',digest_a,60) <> 'denied-authority'
     OR (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-a') <> 60 THEN
    RAISE EXCEPTION 'fixture revocation disclosed a receipt or released a hold';
  END IF;
END $$;

-- Convergence experiment: reserve, declare and stop acquire the SAME scope lock.
-- This is a durable marker of uncertainty only. Actual transport and fencing
-- remain absent; no claim that an external effect did or did not happen.
CREATE FUNCTION storage_contract_fixture.declare_departure(
  p_scope text, p_actor text, p_grant text, p_generation integer,
  p_request_key text, p_digest text
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
  held_units integer;
BEGIN
  IF p_scope IS NULL OR p_actor IS NULL OR p_grant IS NULL OR p_generation IS NULL
     OR p_request_key IS NULL OR p_request_key !~ '^[a-z0-9-]{1,48}$'
     OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN
    RETURN 'denied-input';
  END IF;
  SELECT * INTO authority FROM storage_contract_fixture.scope_state WHERE scope=p_scope FOR UPDATE;
  IF NOT FOUND OR NOT authority.active OR authority.quarantined OR authority.generation <> p_generation OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id=p_grant AND scope=p_scope AND actor=p_actor
      AND capability='fixture.departure' AND generation=authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;
  UPDATE storage_contract_fixture.intent SET state='unknown'
    WHERE scope=p_scope AND actor=p_actor AND request_key=p_request_key AND digest=p_digest
      AND prepared_generation=authority.generation AND state='prepared'
      RETURNING units INTO held_units;
  IF NOT FOUND THEN RETURN 'denied-intent'; END IF;
  INSERT INTO storage_contract_fixture.local_outbox VALUES
    (p_scope, p_actor, p_request_key, p_digest, authority.generation, authority.emitter, held_units, 'declared');
  RETURN 'unknown';
END $$;

CREATE FUNCTION storage_contract_fixture.stop_scope(
  p_scope text, p_actor text, p_grant text, p_generation integer
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
  released integer;
  anomaly boolean;
BEGIN
  IF p_scope IS NULL OR p_actor IS NULL OR p_grant IS NULL OR p_generation IS NULL THEN
    RETURN 'denied-input';
  END IF;
  SELECT * INTO authority FROM storage_contract_fixture.scope_state WHERE scope=p_scope FOR UPDATE;
  IF NOT FOUND OR NOT authority.active OR authority.quarantined OR authority.generation <> p_generation OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id=p_grant AND scope=p_scope AND actor=p_actor
      AND capability='fixture.stop' AND generation=authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;
  -- Only intentions with no departure declaration can be released. Unknown
  -- retains its complete hold; there is no timeout/reconciliation shortcut.
  SELECT EXISTS (SELECT 1 FROM storage_contract_fixture.intent i
    JOIN storage_contract_fixture.local_outbox o USING(scope,actor,request_key)
    WHERE i.scope=p_scope AND i.state='prepared') INTO anomaly;
  WITH refused AS (
    UPDATE storage_contract_fixture.intent i SET state='refused-before-departure'
      WHERE i.scope=p_scope AND i.state='prepared' AND NOT EXISTS (
        SELECT 1 FROM storage_contract_fixture.local_outbox o
        WHERE o.scope=i.scope AND o.actor=i.actor AND o.request_key=i.request_key
      ) RETURNING i.units
  ) SELECT COALESCE(sum(units), 0)::integer INTO released FROM refused;
  UPDATE storage_contract_fixture.scope_state
    SET active=false, quarantined=true, generation=generation+1, reserved=reserved-released,
      closure_generation=NULL, closure_proof=NULL, closure_observer=NULL WHERE scope=p_scope;
  IF anomaly THEN RETURN 'stopped-anomaly'; END IF;
  RETURN 'stopped';
END $$;

INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES
  ('project-c', 1, 100), ('project-d', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-c', 'project-c', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-c', 'project-c', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-c', 'project-c', 'owner-fixture', 'fixture.stop', 1, true),
  ('reserve-d', 'project-d', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-d', 'project-d', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-d', 'project-d', 'owner-fixture', 'fixture.stop', 1, true);

DO $$
BEGIN
  IF storage_contract_fixture.prepare('project-c','actor-fixture','reserve-c',1,'req-one',repeat('c',64),40) <> 'prepared'
     OR storage_contract_fixture.prepare('project-d','actor-fixture','reserve-d',1,'req-one',repeat('d',64),40) <> 'prepared'
     OR storage_contract_fixture.prepare('project-c','actor-fixture','reserve-c',1,'req-two',repeat('c',64),20) <> 'prepared'
     OR storage_contract_fixture.prepare('project-d','actor-fixture','reserve-d',1,'req-two',repeat('d',64),20) <> 'prepared' THEN
    RAISE EXCEPTION 'fixture convergence setup failed';
  END IF;

  IF storage_contract_fixture.declare_departure('project-d','actor-fixture','reserve-d',1,'req-one',repeat('d',64)) <> 'denied-authority'
     OR storage_contract_fixture.declare_departure('project-d','actor-fixture','depart-c',1,'req-one',repeat('d',64)) <> 'denied-authority'
     OR storage_contract_fixture.declare_departure('project-d','actor-fixture','depart-d',1,'req-one',repeat('c',64)) <> 'denied-intent'
     OR storage_contract_fixture.stop_scope('project-d','actor-fixture','stop-d',1) <> 'denied-authority'
     OR storage_contract_fixture.stop_scope('project-d','owner-fixture','stop-d',0) <> 'denied-authority' THEN
    RAISE EXCEPTION 'fixture convergence authority or correlation failed';
  END IF;
END $$;

-- Distinct, synthetic closure and terminal-observation contracts. The fixture
-- accepts no actual provider attestations. No restoration or new emitter.
CREATE FUNCTION storage_contract_fixture.record_closure(
  p_scope text, p_observer text, p_grant text, p_generation integer,
  p_emitter text, p_proof text
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
BEGIN
  IF p_scope IS NULL OR p_observer IS NULL OR p_grant IS NULL OR p_generation IS NULL
     OR p_emitter IS NULL OR p_proof IS NULL OR p_proof !~ '^[a-z0-9-]{1,48}$' THEN
    RETURN 'denied-input';
  END IF;
  SELECT * INTO authority FROM storage_contract_fixture.scope_state WHERE scope=p_scope FOR UPDATE;
  IF NOT FOUND OR authority.active OR NOT authority.quarantined OR authority.generation <> p_generation
     OR authority.emitter <> p_emitter OR p_observer = p_emitter OR EXISTS (
    SELECT 1 FROM storage_contract_fixture.intent WHERE scope=p_scope AND actor=p_observer
  ) OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id=p_grant AND scope=p_scope AND actor=p_observer
      AND capability='fixture.close-proof' AND generation=authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;
  IF authority.closure_proof IS NOT NULL THEN
    IF authority.closure_proof = p_proof AND authority.closure_observer = p_observer THEN RETURN 'closed'; END IF;
    RETURN 'denied-proof';
  END IF;
  UPDATE storage_contract_fixture.scope_state SET closure_generation=p_generation, closure_proof=p_proof, closure_observer=p_observer
    WHERE scope=p_scope;
  RETURN 'closed';
END $$;

CREATE FUNCTION storage_contract_fixture.settle(
  p_scope text, p_observer text, p_grant text, p_generation integer,
  p_actor text, p_request_key text, p_digest text, p_prepared_generation integer,
  p_closure_proof text, p_observation text, p_outcome text, p_actual integer
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
  seen storage_contract_fixture.intent%ROWTYPE;
BEGIN
  IF p_scope IS NULL OR p_observer IS NULL OR p_grant IS NULL OR p_generation IS NULL OR p_actor IS NULL
     OR p_request_key IS NULL OR p_request_key !~ '^[a-z0-9-]{1,48}$'
     OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' OR p_prepared_generation IS NULL
     OR p_closure_proof IS NULL OR p_observation IS NULL OR p_observation !~ '^[a-z0-9-]{1,48}$'
     OR p_outcome IS NULL OR p_outcome NOT IN ('applied', 'known-no-effect')
     OR p_actual IS NULL OR p_actual < 0 OR (p_outcome = 'known-no-effect' AND p_actual <> 0) THEN
    RETURN 'denied-input';
  END IF;
  SELECT * INTO authority FROM storage_contract_fixture.scope_state WHERE scope=p_scope FOR UPDATE;
  IF NOT FOUND OR authority.active OR NOT authority.quarantined OR authority.generation <> p_generation OR p_observer = p_actor
     OR p_observer = authority.emitter OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id=p_grant AND scope=p_scope AND actor=p_observer
      AND capability='fixture.settle' AND generation=authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;
  IF authority.closure_generation IS DISTINCT FROM p_generation OR
     authority.closure_proof IS DISTINCT FROM p_closure_proof THEN RETURN 'denied-closure'; END IF;
  SELECT * INTO seen FROM storage_contract_fixture.intent
    WHERE scope=p_scope AND actor=p_actor AND request_key=p_request_key;
  IF NOT FOUND OR seen.digest <> p_digest OR seen.prepared_generation <> p_prepared_generation OR
     p_actual > seen.units THEN RETURN 'denied-intent'; END IF;
  -- A durable declaration is needed even for a duplicate settlement. Do not
  -- infer an outbox record from an unknown intent or a fabricated observation.
  IF NOT EXISTS (SELECT 1 FROM storage_contract_fixture.local_outbox o
     WHERE o.scope=seen.scope AND o.actor=seen.actor AND o.request_key=seen.request_key
       AND o.digest=seen.digest AND o.declared_generation=seen.prepared_generation AND o.units=seen.units
       AND o.emitter=authority.emitter AND o.state=CASE WHEN seen.state='reconciled' THEN 'reconciled' ELSE 'declared' END) THEN
    RETURN 'denied-outbox';
  END IF;
  IF seen.state = 'reconciled' THEN
    IF seen.observation_id = p_observation AND seen.observation_actor = p_observer AND
      seen.outcome = p_outcome AND seen.actual = p_actual THEN
      RETURN 'reconciled';
    END IF;
    RETURN 'denied-observation';
  END IF;
  IF seen.state <> 'unknown' THEN RETURN 'denied-intent'; END IF;
  -- Same proof ID must not be used for a different intent in this scope.
  IF EXISTS (SELECT 1 FROM storage_contract_fixture.intent WHERE scope=p_scope AND observation_id=p_observation) THEN
    RETURN 'denied-observation';
  END IF;
  UPDATE storage_contract_fixture.intent SET state='reconciled', observation_id=p_observation, observation_actor=p_observer,
    outcome=p_outcome, actual=p_actual WHERE scope=p_scope AND actor=p_actor AND request_key=p_request_key;
  UPDATE storage_contract_fixture.local_outbox SET state='reconciled'
    WHERE scope=p_scope AND actor=p_actor AND request_key=p_request_key;
  UPDATE storage_contract_fixture.scope_state SET reserved=reserved-seen.units, spent=spent+p_actual
    WHERE scope=p_scope;
  RETURN 'reconciled';
END $$;

INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES
  ('project-e', 1, 100), ('project-f', 1, 100), ('project-g', 1, 100), ('project-h', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-e', 'project-e', 'actor-fixture', 'fixture.reserve', 1, true),
  ('stop-e', 'project-e', 'owner-fixture', 'fixture.stop', 1, true),
  ('reserve-f', 'project-f', 'actor-fixture', 'fixture.reserve', 1, true),
  ('stop-f', 'project-f', 'owner-fixture', 'fixture.stop', 1, true),
  ('reserve-g', 'project-g', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-g', 'project-g', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-g', 'project-g', 'owner-fixture', 'fixture.stop', 1, true),
  ('reserve-h', 'project-h', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-h', 'project-h', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-h', 'project-h', 'owner-fixture', 'fixture.stop', 1, true);

-- Synthetic restart gate. No actual worker, transport, restored credentials,
-- trusted attestation or external authorization. The current generation and
-- quarantine latch must be explicit, even after the previous holds are settled.
CREATE TABLE storage_contract_fixture.resume_history (
  scope text NOT NULL REFERENCES storage_contract_fixture.scope_state(scope),
  stopped_generation integer NOT NULL,
  resumed_generation integer NOT NULL CHECK (resumed_generation = stopped_generation + 1),
  old_emitter text NOT NULL,
  new_emitter text NOT NULL CHECK (new_emitter <> old_emitter),
  closure_proof text NOT NULL,
  closure_observer text NOT NULL,
  approver text NOT NULL,
  approval_grant text NOT NULL,
  approval_id text NOT NULL,
  PRIMARY KEY (scope, stopped_generation),
  UNIQUE (scope, approval_id)
);

-- Fixture setup records an explicit, exact owner decision. Not an instruction
-- or authorization obtained from an untrusted caller.
CREATE TABLE storage_contract_fixture.resume_approval (
  scope text NOT NULL REFERENCES storage_contract_fixture.scope_state(scope),
  approval_id text NOT NULL,
  generation integer NOT NULL,
  approver text NOT NULL,
  approval_grant text NOT NULL,
  closure_proof text NOT NULL,
  old_emitter text NOT NULL,
  new_emitter text NOT NULL CHECK (new_emitter <> old_emitter),
  PRIMARY KEY (scope, approval_id)
);

CREATE FUNCTION storage_contract_fixture.resume_scope(
  p_scope text, p_approver text, p_grant text, p_generation integer,
  p_closure_proof text, p_approval text, p_new_emitter text
) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  authority storage_contract_fixture.scope_state%ROWTYPE;
BEGIN
  IF p_scope IS NULL OR p_approver IS NULL OR p_grant IS NULL OR p_generation IS NULL
     OR p_closure_proof IS NULL OR p_approval IS NULL OR p_approval !~ '^[a-z0-9-]{1,48}$'
     OR p_new_emitter IS NULL OR p_new_emitter !~ '^[a-z0-9-]{1,48}$' THEN
    RETURN 'denied-input';
  END IF;
  SELECT * INTO authority FROM storage_contract_fixture.scope_state WHERE scope=p_scope FOR UPDATE;
  IF NOT FOUND OR authority.active OR NOT authority.quarantined OR
     authority.generation <> p_generation OR NOT EXISTS (
    SELECT 1 FROM storage_contract_fixture.grant_state
    WHERE grant_id=p_grant AND scope=p_scope AND actor=p_approver
      AND capability='fixture.resume' AND generation=authority.generation AND active
  ) THEN RETURN 'denied-authority'; END IF;
  IF authority.closure_generation IS DISTINCT FROM p_generation OR
     authority.closure_proof IS DISTINCT FROM p_closure_proof THEN RETURN 'denied-closure'; END IF;
  IF p_new_emitter = authority.emitter OR p_approver = authority.emitter OR
     p_approver = p_new_emitter OR p_approver = authority.closure_observer OR EXISTS (
    SELECT 1 FROM storage_contract_fixture.intent WHERE scope=p_scope AND
      (actor=p_approver OR observation_actor=p_approver)
  ) THEN RETURN 'denied-identity'; END IF;
  IF authority.reserved <> 0 OR EXISTS (
    SELECT 1 FROM storage_contract_fixture.intent
    WHERE scope=p_scope AND state IN ('prepared', 'unknown')
  ) OR EXISTS (SELECT 1 FROM storage_contract_fixture.local_outbox WHERE scope=p_scope AND state='declared') THEN
    RETURN 'denied-unresolved'; END IF;
  IF NOT EXISTS (SELECT 1 FROM storage_contract_fixture.resume_approval WHERE scope=p_scope
     AND approval_id=p_approval AND generation=authority.generation AND approver=p_approver
     AND approval_grant=p_grant AND closure_proof=p_closure_proof AND old_emitter=authority.emitter
     AND new_emitter=p_new_emitter) OR EXISTS (SELECT 1 FROM storage_contract_fixture.resume_history
     WHERE scope=p_scope AND approval_id=p_approval) THEN RETURN 'denied-approval'; END IF;
  IF EXISTS (SELECT 1 FROM storage_contract_fixture.grant_state WHERE scope=p_scope
     AND generation>authority.generation AND active) THEN RETURN 'denied-future-grant'; END IF;
  -- Keep the evidence of previous closure and attribution in history before
  -- clearing the latch. A resumed generation does not restore any older grant.
  INSERT INTO storage_contract_fixture.resume_history VALUES
    (p_scope, authority.generation, authority.generation+1, authority.emitter, p_new_emitter,
     authority.closure_proof, authority.closure_observer, p_approver, p_grant, p_approval);
  -- No old grant is restored even if it would otherwise be applicable. Fixture
  -- mutations of authority outside these functions occur with no workers active.
  UPDATE storage_contract_fixture.grant_state SET active=false WHERE scope=p_scope;
  UPDATE storage_contract_fixture.scope_state SET active=true, quarantined=false,
    generation=generation+1, emitter=p_new_emitter,
    closure_generation=NULL, closure_proof=NULL, closure_observer=NULL WHERE scope=p_scope;
  RETURN 'resumed';
END $$;

INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES
  ('project-i', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-i', 'project-i', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-i', 'project-i', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-i', 'project-i', 'owner-fixture', 'fixture.stop', 1, true);

-- Distinct local scopes for backend interruption and stale backup tests.
INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES
  ('project-j', 1, 100), ('project-k', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-j', 'project-j', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-j', 'project-j', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-j', 'project-j', 'owner-fixture', 'fixture.stop', 1, true),
  ('reserve-k', 'project-k', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-k', 'project-k', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-k', 'project-k', 'owner-fixture', 'fixture.stop', 1, true);

-- Additional fixed local process scope. No actual provider or transport.
INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES ('project-l', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-l', 'project-l', 'actor-fixture', 'fixture.reserve', 1, true),
  ('depart-l', 'project-l', 'actor-fixture', 'fixture.departure', 1, true),
  ('stop-l', 'project-l', 'owner-fixture', 'fixture.stop', 1, true);

-- Privileged test-only contradictory marker fixture. No operational authority.
INSERT INTO storage_contract_fixture.scope_state (scope, generation, cap) VALUES ('project-m', 1, 100);
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('reserve-m','project-m','actor-fixture','fixture.reserve',1,true),
  ('stop-m','project-m','owner-fixture','fixture.stop',1,true);
