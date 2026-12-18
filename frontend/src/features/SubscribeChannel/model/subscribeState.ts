import { isChannelNotFound, isNoDatabase } from '@/api';

export type SubscribeState =
  | { kind: 'idle' }
  | { kind: 'pending'; subscribing: boolean }
  | { kind: 'done'; subscribed: boolean }
  | { kind: 'failed'; message: string };

export const NO_DATABASE_MESSAGE =
  'This node cannot keep subscriptions. Ask the administrator of the node to add its database.';

export const CHANNEL_GONE_MESSAGE = 'This channel is no longer on this node.';

// Unsubscribing never checks that the channel is on INN, so only a subscribe can find it gone.
export function isGoneOnSubscribe(error: unknown, subscribing: boolean, channel: string): boolean {
  return subscribing && isChannelNotFound(error, channel);
}

export function failureMessage(error: unknown, subscribing: boolean, channel: string): string {
  if (isNoDatabase(error)) return NO_DATABASE_MESSAGE;
  if (isGoneOnSubscribe(error, subscribing, channel)) return CHANNEL_GONE_MESSAGE;
  return subscribing ? 'Subscribing failed. Try again.' : 'Unsubscribing failed. Try again.';
}

export function buttonText(subscribed: boolean, state: SubscribeState): string {
  if (state.kind === 'pending') return state.subscribing ? 'Subscribing…' : 'Unsubscribing…';
  return subscribed ? 'Subscribed' : 'Subscribe';
}

export function buttonName(subscribed: boolean, state: SubscribeState, channelName: string): string {
  if (state.kind === 'pending') return `${buttonText(subscribed, state)} ${channelName}`;
  return subscribed ? `Subscribed to ${channelName}, press to unsubscribe` : `Subscribe to ${channelName}`;
}

export function doneMessage(subscribed: boolean, channelName: string): string {
  return subscribed ? `Subscribed to ${channelName}.` : `Unsubscribed from ${channelName}.`;
}
