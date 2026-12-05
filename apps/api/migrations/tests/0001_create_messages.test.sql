-- Integration checks for migration 0001. Run after applying the migration.
BEGIN;

DO $kachima$
DECLARE
  created timestamptz := TIMESTAMPTZ '2026-12-05 10:00:00+00';
BEGIN
  -- A valid active message must be insertable.
  INSERT INTO messages (
    id, message_reference, status, created_at, expires_at
  ) VALUES (
    '00000000-0000-4000-8000-000000000001',
    'migration-test-active',
    'active',
    created,
    created + INTERVAL '1 hour'
  );

  -- Public references must be unique.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000002',
      'migration-test-active',
      'active',
      created
    );
    RAISE EXCEPTION 'duplicate message_reference was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  -- Empty references are rejected.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000003',
      '   ',
      'active',
      created
    );
    RAISE EXCEPTION 'empty message_reference was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Unsupported lifecycle states are rejected.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000004',
      'migration-test-invalid-status',
      'draft',
      created
    );
    RAISE EXCEPTION 'unsupported status was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Expiration must be strictly later than creation.
  BEGIN
    INSERT INTO messages (
      id, message_reference, status, created_at, expires_at
    ) VALUES (
      '00000000-0000-4000-8000-000000000005',
      'migration-test-invalid-expiry',
      'active',
      created,
      created
    );
    RAISE EXCEPTION 'expiry at creation time was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- A consumed message must record its first authorization.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000006',
      'migration-test-invalid-consumed',
      'consumed',
      created
    );
    RAISE EXCEPTION 'consumed message without first authorization was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- A consumed message cannot be first-authorized at or after expiry.
  BEGIN
    INSERT INTO messages (
      id, message_reference, status, created_at, expires_at, first_authorized_at
    ) VALUES (
      '00000000-0000-4000-8000-000000000009',
      'migration-test-consumed-after-expiry',
      'consumed',
      created,
      created + INTERVAL '1 hour',
      created + INTERVAL '1 hour'
    );
    RAISE EXCEPTION 'first authorization at expiry was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- An expired message must have an expiry timestamp.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000010',
      'migration-test-expired-without-expiry',
      'expired',
      created
    );
    RAISE EXCEPTION 'expired message without expires_at was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Revocation must occur strictly before expiry.
  BEGIN
    INSERT INTO messages (
      id, message_reference, status, created_at, expires_at, revoked_at
    ) VALUES (
      '00000000-0000-4000-8000-000000000011',
      'migration-test-revoked-after-expiry',
      'revoked',
      created,
      created + INTERVAL '1 hour',
      created + INTERVAL '1 hour'
    );
    RAISE EXCEPTION 'revocation at expiry was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- A revoked message must record its revocation timestamp.
  BEGIN
    INSERT INTO messages (id, message_reference, status, created_at)
    VALUES (
      '00000000-0000-4000-8000-000000000007',
      'migration-test-invalid-revoked',
      'revoked',
      created
    );
    RAISE EXCEPTION 'revoked message without revoked_at was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Expiration and first authorization timestamps cannot precede creation.
  BEGIN
    INSERT INTO messages (
      id, message_reference, status, created_at, first_authorized_at
    ) VALUES (
      '00000000-0000-4000-8000-000000000008',
      'migration-test-before-creation',
      'consumed',
      created,
      created - INTERVAL '1 second'
    );
    RAISE EXCEPTION 'first authorization before creation was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- The first migration must not introduce sensitive credential/content columns.
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'messages'
      AND column_name IN (
        'access_code',
        'code_verifier',
        'protected_unlock_material',
        'revocation_credential',
        'authorization_grant',
        'photo',
        'payload',
        'plaintext',
        'decryption_key'
      )
  ) THEN
    RAISE EXCEPTION 'sensitive or content column found in messages';
  END IF;
END;
$kachima$;

ROLLBACK;
