# 2M de Matías Gonzalez

App web instalable para un negocio de equipamiento de vehículos: stock, categorías, ventas, servicios realizados y totales por día, semana y mes. Funciona sin internet.

Los totales son en guaraníes. Los precios se pueden cargar en guaraníes o en dólares, con la cotización de internet (open.er-api.com, se actualiza una vez por día) o una fija puesta a mano; cada venta conserva la cotización del momento.

## Publicarla

En GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, elegir la rama y la carpeta `/ (root)`, y guardar.

## Instalarla en el celular

- **Android (Chrome):** abrir la dirección, menú ⋮ → *Agregar a la pantalla principal* → *Instalar*.
- **iPhone (Safari):** abrir la dirección, *Compartir* → *Agregar a inicio*.

## Datos

Se guardan solo en el celular donde se usa la app; no se suben a ningún lado (la consulta de cotización no envía ningún dato) ni se comparten entre celulares. Hay que hacer copias desde *Ajustes → Guardar copia*.

## Modificarla

Son archivos estáticos, sin compilación. Al cambiar cualquiera, subir el número de `VERSION` en `sw.js` para que los celulares reciban la actualización.
