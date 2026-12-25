ALTER TABLE admission_portals ADD COLUMN board_id uuid REFERENCES product_boards(id);
ALTER TABLE admission_intakes ADD COLUMN board_id uuid REFERENCES product_boards(id);
