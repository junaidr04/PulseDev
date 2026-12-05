interface MessageOwnership {
  userId?: string;
  userRole?: string;
  isAiResponse?: boolean;
}

export function canManageMessage(message: MessageOwnership, userId?: string): boolean {
  return Boolean(
    userId &&
      message.userId === userId &&
      !message.isAiResponse &&
      message.userRole !== 'bot'
  );
}
