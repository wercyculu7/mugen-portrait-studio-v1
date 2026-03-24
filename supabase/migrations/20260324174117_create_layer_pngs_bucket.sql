-- Create the layer-pngs bucket (public so compositor can load via URL)
INSERT INTO storage.buckets (id, name, public)
VALUES ('layer-pngs', 'layer-pngs', true)
ON CONFLICT (id) DO NOTHING;

-- Allow anyone to read (public bucket)
CREATE POLICY "Public read layer-pngs"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'layer-pngs');

-- Allow anyone to upload (anon for now, since no auth required)
CREATE POLICY "Allow upload layer-pngs"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'layer-pngs');

-- Allow upsert (update existing files)
CREATE POLICY "Allow update layer-pngs"
ON storage.objects FOR UPDATE
TO public
USING (bucket_id = 'layer-pngs');

-- Allow delete
CREATE POLICY "Allow delete layer-pngs"
ON storage.objects FOR DELETE
TO public
USING (bucket_id = 'layer-pngs');
