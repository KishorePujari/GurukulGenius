ALTER TABLE book_documents ALTER COLUMN encrypted DROP NOT NULL,
  ADD COLUMN managed_path text,
  ADD CHECK (num_nonnulls(encrypted,managed_path)=1),
  ADD FOREIGN KEY (institution_id,managed_path) REFERENCES storage_links(institution_id,path);
ALTER TABLE governance_events ADD COLUMN managed_path text,
  ADD CHECK (num_nonnulls(encrypted,managed_path)<=1),
  ADD FOREIGN KEY (institution_id,managed_path) REFERENCES storage_links(institution_id,path);
ALTER TABLE quality_reviews ADD COLUMN managed_path text,
  ADD CHECK (num_nonnulls(encrypted,managed_path)<=1),
  ADD FOREIGN KEY (institution_id,managed_path) REFERENCES storage_links(institution_id,path);
