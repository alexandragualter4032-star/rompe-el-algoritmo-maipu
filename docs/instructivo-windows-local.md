# Abrir el juego localmente en Windows

Guía para probar el proyecto desde Windows con PowerShell. Está escrita para copiar los comandos tal como aparecen.

## 1. Instalar Bun

Abre **PowerShell** (no pegues este comando en el Explorador de archivos) y ejecuta:

```powershell
powershell -c "irm bun.sh/install.ps1 | iex"
```

Cierra PowerShell, ábrelo de nuevo y comprueba la instalación:

```powershell
bun --version
```

Si Windows dice que `bun` no se reconoce, reinicia la sesión de Windows y prueba otra vez. Bun requiere Windows 10 versión 1809 o posterior. Instrucciones oficiales: <https://bun.sh/docs/installation>.

## 2. Descargar el proyecto

Si Git está instalado, ejecuta estos comandos en PowerShell:

```powershell
Set-Location "$HOME\Documents"
git clone https://github.com/alexandragualter4032-star/rompe-el-algoritmo-maipu.git
Set-Location .\rompe-el-algoritmo-maipu
```

Si no tienes Git, abre el repositorio en GitHub, pulsa **Code → Download ZIP** y extrae el ZIP. Luego, en el Explorador de archivos, abre la carpeta extraída.

### Encontrar `package.json`

`package.json` está en la carpeta principal del proyecto, junto a `README.md` y `bun.lock`. No está dentro de `src`.

En el Explorador de archivos, abre esa carpeta y elige **Abrir en Terminal**. También puedes hacer clic en la barra de dirección, escribir `powershell` y pulsar Enter. En la terminal comprueba que abriste la carpeta correcta:

```powershell
Get-Location
Test-Path .\package.json
Get-ChildItem package.json, bun.lock
```

`Test-Path` debe responder `True`. Los comandos se pegan en PowerShell/Terminal, no en el Explorador de archivos.

## 3. Ejecutar localmente

Desde la carpeta principal que contiene `package.json`, pega:

```powershell
bun install
bun run build
bun run serve
```

Deja abierta esa ventana. En el navegador visita <http://localhost:5173/>. Para detener el servidor, vuelve a PowerShell y pulsa **Ctrl+C**.

Este modo local guarda datos en el computador y sirve para comprobar la página. No copies archivos `.env.local`, claves docentes ni datos de prueba de otra persona.

## 4. Si falla

No busques el archivo `package.json` por todo el computador. Abre la carpeta principal del proyecto y ejecuta:

```powershell
Get-Location
Get-ChildItem
Test-Path .\package.json
bun --version
```

Envía el texto del error y el resultado de esos comandos a quien te ayuda. Antes de compartir una captura, tapa nombres de usuario de Windows, claves, tokens y cualquier URL de base de datos.
