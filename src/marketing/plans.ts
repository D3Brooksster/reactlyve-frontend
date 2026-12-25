// The API sets limits on admin assignment. Only Free is self-service.
export const plans = [
  {
    id: 'free',
    name: 'Free',
    price: '£0',
    period: 'to start',
    use: 'Try it with friends and family.',
    messages: '3 messages',
    reactions: '9 reactions in total',
    perMessage: 3,
    available: true,
  },
  {
    id: 'special-occasion',
    name: 'Special Occasion',
    price: '£3.99',
    period: 'one-off',
    use: 'Share one big announcement with a group.',
    messages: '1 extra message',
    reactions: '10 reactions in total',
    perMessage: 10,
    available: false,
  },
  {
    id: 'plus',
    name: 'Plus',
    price: '£4.99',
    period: 'per month',
    use: 'Send surprises throughout the month.',
    messages: '10 messages a month',
    reactions: '30 reactions a month',
    perMessage: 5,
    available: false,
  },
  {
    id: 'creator',
    name: 'Creator',
    price: '£14.99',
    period: 'per month',
    use: 'Collect more reactions for regular projects.',
    messages: '40 messages a month',
    reactions: '150 reactions a month',
    perMessage: 20,
    available: false,
  },
] as const;

export function planLabel(id?: string) {
  return plans.find(plan => plan.id === id)?.name ?? 'Custom';
}
