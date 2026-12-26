-- Older onboarding jobs predate the institution type column. Do not infer
-- types for manual institutions or replace an operator's later selection.
UPDATE institutions i SET institution_type=j.template_code
FROM onboarding_jobs j
WHERE j.institution_id=i.id AND i.institution_type IS NULL
  AND j.template_code IN ('SCHOOL','PRIMARY','PRESCHOOL','JUNIOR','COLLEGE','UNIVERSITY','TRAINING','BLANK');
