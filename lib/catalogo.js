// Catálogo de CafeTech (fuente de datos del servidor). Precios en MXN con IVA incluido.
const CATEGORIAS = ["Calientes", "Fríos", "Panadería", "Snacks"];

const PRODUCTOS = [
  { id: "c01", nombre: "Americano", cat: "Calientes", precio: 35, desc: "Espresso doble con agua caliente. 12 oz.", detalle: "Preparado con café de altura de Chiapas, tueste medio. Se sirve en vaso de 12 oz; puedes pedirlo con leche aparte.", kcal: 10 },
  { id: "c02", nombre: "Espresso", cat: "Calientes", precio: 30, desc: "Shot doble de café de Chiapas.", detalle: "Extracción de 25 a 30 segundos con 18 g de café. Notas a chocolate y nuez.", kcal: 5 },
  { id: "c03", nombre: "Capuchino", cat: "Calientes", precio: 48, desc: "Espresso, leche vaporizada y espuma.", detalle: "Un tercio de espresso, un tercio de leche y un tercio de espuma. Se puede pedir con leche deslactosada o de almendra.", kcal: 120 },
  { id: "c04", nombre: "Latte", cat: "Calientes", precio: 50, desc: "Espresso con leche cremosa. 12 oz.", detalle: "Espresso doble con leche vaporizada y una capa delgada de espuma.", kcal: 190 },
  { id: "c05", nombre: "Mocha", cat: "Calientes", precio: 55, desc: "Latte con chocolate semiamargo.", detalle: "Espresso, chocolate semiamargo derretido y leche vaporizada.", kcal: 290 },
  { id: "c06", nombre: "Chocolate caliente", cat: "Calientes", precio: 45, desc: "Chocolate de mesa oaxaqueño.", detalle: "Chocolate de mesa batido con leche y un toque de canela.", kcal: 260 },
  { id: "f01", nombre: "Cold brew", cat: "Fríos", precio: 52, desc: "Extracción en frío de 18 horas.", detalle: "Café molido grueso reposado 18 horas en agua fría. Menos acidez y más dulzor natural.", kcal: 5 },
  { id: "f02", nombre: "Frappé de caramelo", cat: "Fríos", precio: 62, desc: "Café, hielo, leche y caramelo.", detalle: "Licuado de café, hielo, leche y salsa de caramelo, con crema batida opcional.", kcal: 380 },
  { id: "f03", nombre: "Latte helado", cat: "Fríos", precio: 55, desc: "Espresso, leche fría y hielo.", detalle: "Espresso doble servido sobre hielo con leche fría.", kcal: 150 },
  { id: "f04", nombre: "Limonada mineral", cat: "Fríos", precio: 38, desc: "Limón natural y agua mineral.", detalle: "Jugo de limón recién exprimido, agua mineral y jarabe natural.", kcal: 110 },
  { id: "p01", nombre: "Concha", cat: "Panadería", precio: 20, desc: "Pan dulce tradicional del día.", detalle: "Pan de la panadería local, horneado cada mañana. Vainilla o chocolate según disponibilidad.", kcal: 300 },
  { id: "p02", nombre: "Croissant", cat: "Panadería", precio: 32, desc: "Hojaldre de mantequilla.", detalle: "Croissant de mantequilla, se puede pedir calentado.", kcal: 270 },
  { id: "p03", nombre: "Muffin de arándano", cat: "Panadería", precio: 35, desc: "Horneado esta mañana.", detalle: "Muffin esponjoso con arándanos enteros.", kcal: 340 },
  { id: "s01", nombre: "Sándwich de pavo", cat: "Snacks", precio: 68, desc: "Pan integral, pavo, queso y vegetales.", detalle: "Pan integral tostado, pechuga de pavo, queso manchego, lechuga, jitomate y aderezo de la casa.", kcal: 420 },
  { id: "s02", nombre: "Bagel con queso crema", cat: "Snacks", precio: 45, desc: "Bagel tostado con queso crema.", detalle: "Bagel natural tostado con queso crema.", kcal: 350 },
  { id: "s03", nombre: "Galleta de avena", cat: "Snacks", precio: 18, desc: "Avena, pasas y canela.", detalle: "Galleta grande de avena con pasas y canela.", kcal: 190 }
].map((p) => ({ ...p, img: `/img/${p.id}.jpg` }));

// Promoción según el día de la semana (la calcula el servidor)
const PROMOS = [
  { dia: "domingo", titulo: "Cerrado", texto: "Abrimos de lunes a sábado de 7:00 a 20:00." },
  { dia: "lunes", titulo: "2x1 en americanos", texto: "De 7:00 a 9:00 h.", producto: "c01" },
  { dia: "martes", titulo: "Latte + concha $65", texto: "Combo estudiante todo el día.", producto: "c04" },
  { dia: "miércoles", titulo: "15 % en fríos", texto: "En todas las bebidas frías.", producto: "f01" },
  { dia: "jueves", titulo: "Capuchino $40", texto: "Precio especial todo el día.", producto: "c03" },
  { dia: "viernes", titulo: "Frappé grande al precio del chico", texto: "De 13:00 a 15:00 h.", producto: "f02" },
  { dia: "sábado", titulo: "Pan dulce 2x1", texto: "En conchas y muffins.", producto: "p01" }
];

// Hora local de la cafetería (México, UTC-6)
function ahoraCafeteria() {
  return new Date(Date.now() - 6 * 3600 * 1000);
}
function promoDelDia() {
  return PROMOS[ahoraCafeteria().getUTCDay()];
}
function producto(id) {
  return PRODUCTOS.find((p) => p.id === id);
}

// Ubicación de la cafetería (campus) para calcular distancias en el cliente
const UBICACION = { nombre: "CafeTech · Edificio de laboratorios", lat: 18.6461, lng: -91.8219 };

module.exports = { CATEGORIAS, PRODUCTOS, PROMOS, promoDelDia, producto, ahoraCafeteria, UBICACION };
