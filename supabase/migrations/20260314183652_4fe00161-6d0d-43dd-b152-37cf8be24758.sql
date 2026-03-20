
-- Create storage bucket for layer PNGs
INSERT INTO storage.buckets (id, name, public)
VALUES ('layer-pngs', 'layer-pngs', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload
CREATE POLICY "Authenticated users can upload layer PNGs"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'layer-pngs');

-- Allow authenticated users to update their uploads
CREATE POLICY "Authenticated users can update layer PNGs"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'layer-pngs');

-- Allow public read access
CREATE POLICY "Public read access for layer PNGs"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'layer-pngs');

-- Allow authenticated users to delete
CREATE POLICY "Authenticated users can delete layer PNGs"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'layer-pngs');
