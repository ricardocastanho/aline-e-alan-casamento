import { z } from "zod";

export const giftSeeds = [
  {
    name: "Café da manhã na cama",
    description: "Para começar o dia com carinho e preguiça.",
    price_cents: 8000,
    image_url: "/gifts/1-coffe.jpeg",
    sort_order: 1,
  },
  {
    name: "Vale uma folga da academia",
    description: "Hoje o treino é outro: descansar juntinhos!",
    price_cents: 12000,
    image_url: "/gifts/2-gym-day-off.jpeg",
    sort_order: 2,
  },
  {
    name: "Rodada de drinks",
    description: "Um brinde aos novos capítulos da nossa história.",
    price_cents: 15000,
    image_url: "/gifts/3-drinks.jpeg",
    sort_order: 3,
  },
  {
    name: "Piquenique dos recém-casados",
    description: "Uma toalha na grama, delícias para compartilhar e um momento especial só nosso. ❤️",
    price_cents: 15000,
    image_url: "/gifts/4-picnic.jpeg",
    sort_order: 4,
  },
  {
    name: "Primeiro lugar na fila do buffet",
    description: "Para garantir a comida quentinha e não perder tempo esperando!",
    price_cents: 18000,
    image_url: "/gifts/7-buffet.jpeg",
    sort_order: 5,
  },
  {
    name: "Plano mensal de cabelo e barba do noivo",
    description: "Porque o noivo também precisa estar sempre alinhado e bonito!",
    price_cents: 18000,
    image_url: "/gifts/9-groom-barber.jpeg",
    sort_order: 6,
  },
  {
    name: "Almoço de domingo",
    description: "Sabores e boas conversas em um domingo a dois.",
    price_cents: 20000,
    image_url: "/gifts/5-lunch.jpeg",
    sort_order: 7,
  },
  {
    name: "Dia de jogo sem reclamações da esposa",
    description: "Uma folguinha para torcer em paz!",
    price_cents: 25000,
    image_url: "/gifts/6-sports.jpeg",
    sort_order: 8,
  },
  {
    name: "Mensalidade dos noivos marombeiros",
    description: "Porque o casamento é para sempre, mas o shape também precisa continuar!",
    price_cents: 25000,
    image_url: "/gifts/8-gym-month.jpeg",
    sort_order: 9,
  },
  {
    name: "Babá das meninas Sol e Liz",
    description: "Porque os pais também precisam de um tempinho a dois!",
    price_cents: 25000,
    image_url: "/gifts/11-sol-and-liz-babysitter.jpeg",
    sort_order: 10,
  },
  {
    name: "Jantar romântico",
    description: "Uma noite à luz de velas para celebrar o nosso amor.",
    price_cents: 25000,
    image_url: "/gifts/12-romantic-dinner.jpeg",
    sort_order: 11,
  },
  {
    name: "Calmantes para a noiva",
    description: "Ajude a noiva a ter um dia tranquilo (e os nervos em dia!).",
    price_cents: 30000,
    image_url: "/gifts/10-bride-calm-pills.jpeg",
    sort_order: 12,
  },
  {
    name: "Kit sobrevivência para intolerantes",
    description: "Um carinho especial para a noiva não passar vontade.",
    price_cents: 30000,
    image_url: "/gifts/13-intolerant-kit.jpeg",
    sort_order: 13,
  },
  {
    name: "Day spa para os noivos",
    description: "Uma pausa de cuidado e tranquilidade para nós dois.",
    price_cents: 50000,
    image_url: "/gifts/14-spa.jpeg",
    sort_order: 14,
  },
  {
    name: "Diária na cabana",
    description: "Um refúgio aconchegante para aproveitar a vida a dois.",
    price_cents: 60000,
    image_url: "/gifts/16-cabin-day.jpeg",
    sort_order: 15,
  },
  {
    name: "Passeio da lua de mel",
    description: "Novos lugares e lembranças que levaremos para sempre.",
    price_cents: 80000,
    image_url: "/gifts/15-special-tour.jpeg",
    sort_order: 16,
  },
  {
    name: "Viagem especial de lua de mel",
    description: "Um destino romântico para transformar nossa viagem em uma lembrança inesquecível.",
    price_cents: 120000,
    image_url: "/gifts/17-special-trip.jpeg",
    sort_order: 17,
  },
  {
    name: "Pé na areia dos recém-casados",
    description: "Um dia de sol, mar e muito amor.",
    price_cents: 150000,
    image_url: "/gifts/18-foot-in-the-sand.jpeg",
    sort_order: 18,
  },
  {
    name: "Vale uma viagem especial sem olhar o extrato bancário",
    description: "Sonhar não custa nada, realizar custa!",
    price_cents: 250000,
    image_url: "/gifts/19-plane-trip-without-look-account-tatement.jpeg",
    sort_order: 19,
  },
  {
    name: "Escapadinha romântica para Gramado",
    description: "Friozinho, fondue, vinho e muito amor! Um destino perfeito para viver momentos inesquecíveis a dois.",
    price_cents: 350000,
    image_url: "/gifts/20-gramado-trip.jpeg",
    sort_order: 20,
  },
];

export const featuredGiftNames: readonly string[] = [
  "Primeiro lugar na fila do buffet",
  "Almoço de domingo",
  "Jantar romântico",
  "Day spa para os noivos",
];

export const giftSelectionSchema = z.object({
  guestId: z.string().uuid(),
  giftIds: z.array(z.string().uuid()).refine((ids) => new Set(ids).size === ids.length),
});

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function selectionTotal(items: { price_cents_at_selection: number }[]) {
  return items.reduce((total, item) => total + item.price_cents_at_selection, 0);
}
