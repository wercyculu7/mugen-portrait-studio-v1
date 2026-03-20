
CREATE POLICY "Allow public upload to layer-pngs"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'layer-pngs');

CREATE POLICY "Allow public read from layer-pngs"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'layer-pngs');

CREATE POLICY "Allow public update on layer-pngs"
ON storage.objects FOR UPDATE TO anon, authenticated
USING (bucket_id = 'layer-pngs');

CREATE POLICY "Allow public delete from layer-pngs"
ON storage.objects FOR DELETE TO anon, authenticated
USING (bucket_id = 'layer-pngs');
