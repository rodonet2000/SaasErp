# Configuracion de Cloudflare R2 (almacenamiento de archivos de estudios)

Los archivos subidos desde recepcion (imagenes, PDFs, DICOM, ZIP de Romexis/OnDemand, etc.)
se almacenan en un bucket de Cloudflare R2 usando la API compatible con S3.

## Variables de entorno requeridas

Agrega estas variables al archivo de entorno del proyecto (`.env.local` en desarrollo,
variables de entorno del proveedor en produccion):

```
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
R2_BUCKET=<bucket-name>
R2_ACCESS_KEY_ID=<access-key-id>
R2_SECRET_ACCESS_KEY=<secret-access-key>
```

- `R2_ENDPOINT`: endpoint de la cuenta de Cloudflare R2 (API S3). **Obligatorio, sin valor por
  defecto**: un fallback haria que esta instalacion escribiera archivos en el bucket de otra.
- `R2_BUCKET`: nombre del bucket. **Obligatorio**, creado especificamente para esta instalacion.
- `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`: credenciales de un API Token de R2 con permisos
  de lectura/escritura sobre el bucket (Cloudflare Dashboard → R2 → Manage API Tokens).

## Comportamiento sin credenciales

Si `R2_ACCESS_KEY_ID` o `R2_SECRET_ACCESS_KEY` no estan configuradas, el endpoint
`POST /api/archivos/upload` responde `503` con el mensaje:
"Almacenamiento no configurado. Configura las credenciales de R2."

El registro de enlaces externos (WeTransfer, etc.) via `POST /api/archivos` sigue
funcionando sin estas credenciales, ya que no depende de R2.
