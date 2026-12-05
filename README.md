# MiParada

## Título del Proyecto y Descripción General

MiParada es una aplicación web para consultar rutas de transporte público urbano en Valencia, Carabobo, Venezuela. Busca resolver una incertidumbre común para quienes esperan en una parada: no saber cuándo llegará el autobús ni si tendrá asientos disponibles. La aplicación muestra las próximas llegadas a Parada Centro, información de las rutas y la disponibilidad de asientos para ayudar a planificar cada viaje.

## Tecnologías y Librerías Utilizadas

- **HTML5:** estructura y contenido de la interfaz.
- **CSS3:** estilos visuales y diseño adaptable a distintos tamaños de pantalla.
- **JavaScript puro:** lógica de consulta, búsqueda, registro y visualización, sin frameworks.
- **JSON:** almacenamiento local inicial de rutas y unidades en `data.json`.
- **localStorage:** persistencia en el navegador de las unidades registradas y las paradas favoritas.
- **Google Fonts (Plus Jakarta Sans):** tipografía de la aplicación.
- **SVG:** íconos de la interfaz y mapa esquemático de las rutas.
- **Extensión Live Server de VS Code:** servidor local para ejecutar la aplicación.

## Estructura del Repositorio

- `index.html`: estructura de la página y contenedores de las secciones.
- `style.css`: estilos, colores y reglas de diseño adaptable.
- `app.js`: carga y presentación de los datos, cálculo de llegadas, búsquedas, registro de unidades, mapa y favoritos.
- `data.json`: datos iniciales de rutas, paradas y unidades.
- `README.md`: documentación del proyecto e instrucciones de uso.

## Instrucciones de Instalación y Configuración

1. Instala [Visual Studio Code](https://code.visualstudio.com/), si todavía no está instalado.
2. Abre en VS Code la carpeta del proyecto que contiene `index.html`, `app.js` y `data.json`.
3. En la vista de extensiones, busca e instala **Live Server**.
4. En el explorador de archivos de VS Code, haz clic derecho sobre `index.html` y selecciona **Open with Live Server**.
5. Se abrirá la aplicación en el navegador mediante una dirección local, normalmente `http://127.0.0.1:5500`. Si ese puerto está ocupado, Live Server puede usar otro.

No abras `index.html` con doble clic: la aplicación carga `data.json` mediante `fetch`, y el navegador no permite esa solicitud desde una página abierta directamente con el protocolo `file://`. Debe ejecutarse desde un servidor local como Live Server.

## Guía Rápida de Uso

1. **Consultar próximas llegadas:** revisa las tarjetas de la sección “Próximas llegadas”, ordenadas por tiempo estimado. El ETA se calcula como (distancia a la parada ÷ velocidad promedio de la ruta) × 60, redondeado hacia arriba a minutos; el contador baja un minuto cada 10 segundos. En pantallas móviles se muestran inicialmente cinco; pulsa **Ver más unidades** para mostrar las demás.
2. **Ver el recorrido:** selecciona una tarjeta para expandirla y consultar las paradas de su ruta. Parada Centro aparece resaltada.
3. **Buscar rutas:** escribe el número o nombre de una ruta en el buscador de la tabla para filtrar los resultados.
4. **Registrar una unidad:** completa la placa, ruta, capacidad, asientos disponibles y distancia a la parada; luego pulsa **Registrar unidad**. Las unidades registradas aparecen en las llegadas y se guardan en `localStorage`.
5. **Eliminar una unidad registrada:** expande su tarjeta y pulsa **Eliminar unidad**. Este botón aparece en unidades añadidas desde el formulario, no en las que vienen de `data.json`.
6. **Marcar paradas favoritas:** en “Mis paradas favoritas”, pulsa la estrella de una parada para guardarla o quitarla de favoritos. La selección se conserva en `localStorage`.
7. **Consultar el mapa:** en el panel del mapa, selecciona una ruta para ver su trazado esquemático, las paradas, el autobús y el marcador “Tú estás aquí”.

Autora: Claudia Salcedo, UNITEC, 2026
