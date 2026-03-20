-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Authenticated users can upload PSD templates" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read PSD templates" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete PSD templates" ON storage.objects;

-- Make bucket public
UPDATE storage.buckets SET public = true WHERE id = 'psd-templates';

-- Allow anyone to upload
CREATE POLICY "Anyone can upload PSD templates"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'psd-templates');

-- Allow anyone to read
CREATE POLICY "Anyone can read PSD templates"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'psd-templates');

-- Allow anyone to delete
CREATE POLICY "Anyone can delete PSD templates"
ON storage.objects FOR DELETE
TO public
USING (bucket_id = 'psd-templates');