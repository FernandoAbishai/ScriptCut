<p align="center">
  <img src="frontend/public/brand/scriptcut-wordmark.svg" width="280" alt="ScriptCut" />
</p>

<h1 align="center">Edita el vídeo desde la transcripción</h1>

<p align="center">
  Quita una frase, convierte un capítulo en un clip o guarda la voz editada.<br />
  ScriptCut funciona en tu Mac. El editor es gratuito, de código abierto y sin registro.
</p>

<p align="center">
  <strong><a href="https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/ScriptCut-v1.0.0-alpha.1-arm64.dmg">Descargar ScriptCut para Mac ↓</a></strong>
  &nbsp; · &nbsp; <a href="https://blog.triherm.com/ScriptCut/es.html">Probar un corte en el navegador</a>
  &nbsp; · &nbsp; <a href="README.md">English</a>
  &nbsp; · &nbsp; <a href="#tu-primera-edición">Primera edición</a>
  &nbsp; · &nbsp; <a href="#homebrew">Homebrew</a>
</p>

<p align="center">
  Apple Silicon · macOS 15 o posterior · <a href="https://github.com/FernandoAbishai/ScriptCut/releases/tag/v1.0.0-alpha.1">v1.0.0-alpha.1</a> · 278 MB<br />
  Firma ad hoc, sin notarización de Apple. <a href="https://blog.triherm.com/ScriptCut/es.html#verify">Verifica el instalador en tu Mac</a> antes de abrirlo.
</p>

![ScriptCut con la primera palabra tachada, una frase seleccionada y tres capítulos en la onda de audio](docs/assets/scriptcut-1-transcript.png)

## Tu primera edición

1. Abre el DMG y arrastra **ScriptCut** a **Aplicaciones**. Si macOS bloquea la apertura, revisa el archivo y su procedencia. Usa **Ajustes del Sistema → Privacidad y seguridad → Abrir de todos modos** solo si verificaste la descarga oficial y confías en ella.
2. Pulsa **Try sample project**. Selecciona **Well,** y presiona <kbd>Delete</kbd>. Escucha el resultado con la barra espaciadora. **Review cuts** te permite recuperar la palabra.
3. Selecciona **Keep the moment that tells the story.** Pulsa **Draft clip** para preparar un clip o **Export → Export Video** para guardar la edición completa. **Reveal in Finder** te lleva al archivo.

La interfaz de esta versión está en inglés. Puedes transcribir en español y buscar «camara» para encontrar «cámara». El [ejemplo en inglés](samples/transcript-basics) funciona sin conexión. La primera vez que transcribes tu propia grabación, ScriptCut descarga y verifica Whisper Base (unos 145 MB). Después puedes reutilizarlo sin conexión.

## Qué puedes crear

| Material | En el editor | Resultado |
| --- | --- | --- |
| Entrevista o tutorial | Haz doble clic para corregir una palabra. Usa <kbd>M</kbd> para marcar un capítulo. | Un vídeo con capítulos que se ajustan a tus cortes. |
| Grabación larga | En **Create Clips → Find clips locally**, elige 15, 30 o 60 segundos. Revisa las sugerencias basadas en pausas y frases. | Clips verticales, cuadrados o con el encuadre original, exportados por lotes. |
| Voz en WAV, M4A, MP3 o FLAC | Selecciona las palabras que quieras quitar y escucha la edición. | Un WAV a 48 kHz o un vídeo con la onda animada. |
| Edición terminada | Abre **Export text**. | TXT, SRT, WebVTT o una lista de capítulos. Este DMG guarda los subtítulos del vídeo en un archivo SRT aparte. |

<details>
<summary>Ver la preparación del clip y la exportación</summary>

![Preparación de un clip con tiempos, encuadre y subtítulos](docs/assets/scriptcut-1-clips.png)

![Exportación con capítulos y subtítulos separados](docs/assets/scriptcut-1-workspace.png)

</details>

## Verifica el instalador

Abre el [verificador local](https://blog.triherm.com/ScriptCut/es.html#verify) y selecciona el DMG. La comprobación se hace en el navegador y el archivo se queda en tu Mac.

Si prefieres Terminal, descarga el DMG y [SHA256SUMS.txt](https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/SHA256SUMS.txt) de la [misma versión](https://github.com/FernandoAbishai/ScriptCut/releases/tag/v1.0.0-alpha.1). Abre en Terminal la carpeta que contiene ambos archivos y ejecuta el comando.

```sh
shasum -a 256 -c SHA256SUMS.txt
```

Espera a ver `OK` junto al nombre del DMG. Si hay diferencias, descarta el archivo. [Verificación de procedencia](docs/VERIFY_RELEASE.md) · [Todas las versiones](https://github.com/FernandoAbishai/ScriptCut/releases).

## Homebrew

Si ya usas Homebrew, puedes instalar el mismo DMG desde este repositorio. [Revisa el cask](Casks/scriptcut.rb) antes de confiar en él. El permiso se limita a esta fórmula de instalación. Si instalaste ScriptCut a mano, actualízalo con el DMG para evitar conflictos.

```sh
brew tap fernandoabishai/scriptcut https://github.com/FernandoAbishai/ScriptCut.git
brew trust --cask fernandoabishai/scriptcut/scriptcut
brew install --cask fernandoabishai/scriptcut/scriptcut
```

## Privacidad, actualizaciones y ayuda

- **Trabajo local.** La edición, la transcripción con Whisper y la exportación funcionan sin una cuenta ni una clave de IA. Las funciones opcionales pueden usar Ollama o enviar parte de la transcripción o instrucciones a un proveedor externo que configures.
- **Actualización.** Guarda el proyecto, haz una copia del `.scriptcut` y del medio original y cierra ScriptCut. Reemplaza la app con el nuevo DMG o, si usaste Homebrew, ejecuta `brew update` y `brew upgrade --cask fernandoabishai/scriptcut/scriptcut`. Prueba la nueva versión con una copia. Las versiones anteriores pueden perder los capítulos al guardar.
- **Compatibilidad.** Este instalador incluye Python y FFmpeg. Revisa los requisitos si usas otra versión. Los instaladores para Mac Intel, Windows y Linux quedan fuera de esta alfa.
- **Ayuda.** [Informa de un problema](https://github.com/FernandoAbishai/ScriptCut/issues/new?template=beta_feedback.yml) e indica la versión, el chip y macOS. Evita compartir grabaciones, transcripciones, claves y datos privados en público.

[Guía de uso](docs/USER_GUIDE.md) · [Atajos](docs/USER_GUIDE.md#keyboard-shortcuts) · [Cambios](CHANGELOG.md) · [Desarrollo](docs/DEVELOPMENT.md) · [Seguridad](SECURITY.md)

## Licencia y créditos

ScriptCut es software libre bajo [AGPL-3.0-or-later](LICENSE). El proyecto continúa el trabajo de [DataAnts-AI/CutScript](https://github.com/DataAnts-AI/CutScript) y conserva el [aviso MIT original](LICENSES/CutScript-MIT.txt).

[Avisos de terceros](THIRD_PARTY_NOTICES.md) · [Créditos](ACKNOWLEDGEMENTS.md) · [Marcas](TRADEMARKS.md) · [Otras licencias](COMMERCIAL-LICENSING.md)
