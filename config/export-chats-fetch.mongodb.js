const convos = db.conversations
  .find(
    { isTemporary: { $ne: true } },
    {
      conversationId: 1,
      title: 1,
      user: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  )
  .toArray();

const messages = db.messages
  .find(
    { isTemporary: { $ne: true } },
    {
      messageId: 1,
      conversationId: 1,
      sender: 1,
      text: 1,
      content: 1,
      isCreatedByUser: 1,
      createdAt: 1,
      model: 1,
      endpoint: 1,
      user: 1,
    },
  )
  .sort({ createdAt: 1 })
  .toArray();

print(JSON.stringify({ conversations: convos, messages: messages }));
