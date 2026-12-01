-- Which business document an upload is (pan, bank, fssai, gst, clinic), so reviewers see it by name.
ALTER TABLE vm.media ADD COLUMN label text;
CREATE INDEX media_account_docs_idx ON vm.media (account_id) WHERE purpose = 'document';
