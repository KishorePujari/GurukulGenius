CREATE TABLE family_hours (
  institution_id uuid PRIMARY KEY REFERENCES institutions,
  opens time NOT NULL,
  closes time NOT NULL,
  CHECK(opens<>closes)
);
