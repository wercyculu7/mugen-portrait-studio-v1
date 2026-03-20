INSERT INTO storage.buckets (id, name, public)
VALUES ('psd-templates', 'psd-templates', false);

CREATE POLICY "Authenticated users can upload PSD templates"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'psd-templates');

CREATE POLICY "Authenticated users can read PSD templates"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'psd-templates');

CREATE POLICY "Authenticated users can delete PSD templates"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'psd-templates');