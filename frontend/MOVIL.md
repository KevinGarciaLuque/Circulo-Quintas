# App para Android y iPhone

La app de las tiendas abre `https://circulo-quintas.up.railway.app` dentro de un contenedor (Capacitor). Los cambios que subas a Railway llegan a los celulares sin publicar una versión nueva. Solo hay que recompilar si cambian los iconos, los permisos, los complementos o la dirección.

## Sin conexión

En Android la app abre sin internet después de haberla usado una vez con conexión, si se marcó «Mantener mi sesión iniciada». La primera vez necesita internet.

## Android

Requiere Android Studio y **Java 21** (Gradle no funciona con Java 25). En Android Studio se elige en *Settings → Build Tools → Gradle → Gradle JDK*.

```
npm run build
npx cap sync android
npx cap open android
```

Desde la terminal, con `JAVA_HOME` apuntando a Java 21:

```
cd android
gradlew.bat assembleDebug
```

El APK de prueba queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Se puede copiar a un celular e instalar.

## iPhone

Se necesita una Mac con Xcode (o un servicio de compilación en la nube): `npm install`, `npm run build`, `npx cap sync ios`, `npx cap open ios`. **Todavía no se ha compilado ni probado.**

## Antes de publicar en las tiendas

- **Identificador** `com.circuloquintas.app` (en `capacitor.config.json`, `android/app/build.gradle` y Xcode): después de publicar ya no se puede cambiar.
- **Dirección**: si usarás un dominio propio, cámbialo antes en `capacitor.config.json`.
- **Privacidad**: la página es `/privacidad.html`. Las tiendas piden además un correo de contacto.
- **Cuenta de prueba** para los revisores, con una banda y canciones.
- **Cobros**: las tiendas no permiten invitar a pagar por fuera de ellas. Conviene revisar los textos sobre el plan antes de enviar.
- **Apple** puede rechazar apps que solo muestran un sitio web. Si ocurre, habrá que incluir la app dentro del paquete y adaptar las sesiones.
- **Firma**: Android necesita una clave de subida (Android Studio: *Build → Generate Signed Bundle*). Guárdala fuera del repositorio y haz copia.
- **Google Play**: pago único de unos 25 USD; las cuentas personales nuevas deben hacer antes una prueba cerrada. **Apple**: unos 99 USD al año.
