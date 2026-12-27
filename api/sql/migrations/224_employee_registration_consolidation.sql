-- Preserve legacy settings as a read-only snapshot. Do not invent an actor for system defaults.
ALTER TABLE student_registration_designs ALTER COLUMN updated_by DROP NOT NULL;
CREATE FUNCTION pg_temp.merge_hr_requirements(original jsonb, additions jsonb)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT coalesce(jsonb_agg(item ORDER BY ord),'[]') || additions
  FROM jsonb_array_elements(original) WITH ORDINALITY AS old(item,ord)
  WHERE NOT EXISTS (SELECT FROM jsonb_array_elements(additions) f WHERE f->>'fieldKey'=item->>'fieldKey')
$$;
WITH requirements AS (
 SELECT institution_id,updated_by,jsonb_build_object('fieldKey','employee.'||key,'mode','required') AS rule
 FROM staff_validation_rules CROSS JOIN LATERAL (VALUES
 ('panNumber',require_pan),('aadhaarNumber',require_aadhaar),('dateOfBirth',require_dob),
 ('gender',require_gender),('email',require_email),('addressLine1',require_address),('city',require_address),
 ('emergencyContactMobile',require_emergency_contact),('bloodGroup',require_blood_group),
 ('bankAccountName',require_bank_details),('bankAccountNumber',require_bank_details),
 ('bankIfsc',require_bank_details),('profilePhotoUrl',require_profile_photo)) f(key,enabled)
 WHERE is_active AND enabled
 UNION
 SELECT institution_id,updated_by,jsonb_build_object('fieldKey','custom.doc_'||md5(category||code),
   'mode','required','label',left(replace(trim(code),'_',' '),90),'stage','Admission',
   'inputType','select','choices',jsonb_build_array('Received','Verified'),'audience',category,'proof',true)
 FROM staff_validation_rules CROSS JOIN (VALUES ('TEACHING'),('NON_TEACHING')) t(category)
 CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(mandatory_docs_json->category)='array'
   THEN mandatory_docs_json->category ELSE '[]' END) d(code)
 WHERE is_active AND trim(code)<>''
)
INSERT INTO student_registration_designs AS existing
 (institution_id,updated_by,registration_type,revision,published_revision,publication_id,published)
SELECT institution_id,updated_by,'employee',1,1,nextval('registration_publication_seq'),jsonb_agg(rule ORDER BY rule->>'fieldKey')
 FROM requirements GROUP BY institution_id,updated_by
ON CONFLICT (institution_id,registration_type) WHERE campus_id IS NULL DO UPDATE SET
 revision=existing.revision+1,published_revision=existing.revision+1,publication_id=excluded.publication_id,
 published=pg_temp.merge_hr_requirements(existing.published,excluded.published),
 draft=CASE WHEN existing.draft IS NOT NULL THEN pg_temp.merge_hr_requirements(existing.draft,excluded.published) END,
 updated_at=now();
