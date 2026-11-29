import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Bot } from 'lucide-react';
import { getChat, sendQuery, createChat } from '@/services/api';
import { useChatStore } from '@/store';
import type { Message, QueryFilters } from '@/types';
import { ChatSidebar, SidebarToggle } from '@/features/chat/ChatSidebar';
import { MessageBubble } from '@/features/chat/MessageBubble';
import { InputBar } from '@/features/chat/InputBar';
import { SuggestedQuestions } from '@/features/chat/SuggestedQuestions';
import { SourcePanel } from '@/features/chat/SourcePanel';
import { ChatMessageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/common/ErrorBoundary';
import { useToast } from '@/components/common/Toast';
import { generateId } from '@/lib/utils';

export function ChatPage() {
  const { id: urlChatId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { setSelectedCitation } = useChatStore();

  const [localMessages, setLocalMessages] = useState<Message[]>([]);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [activeChatId, setActiveChatId] = useState<string | null>(urlChatId ?? null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const streamIntervalRef = useRef<number | null>(null);
  const isNew = !urlChatId;

  const stopStream = useCallback(() => {
    if (streamIntervalRef.current !== null) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }
    setStreamingId(null);
    setStreamingText('');
  }, []);

  useEffect(() => () => stopStream(), [stopStream]);

  // Load existing chat
  const { data: chat, isLoading, isError, refetch } = useQuery({
    queryKey: ['chat', urlChatId],
    queryFn: () => getChat(urlChatId!),
    enabled: !!urlChatId,
    staleTime: 30_000,
  });

  // Sync route changes and loaded messages
  useEffect(() => {
    stopStream();
    setSelectedCitation(null);
    if (!urlChatId) {
      setLocalMessages([]);
      setActiveChatId(null);
    } else if (chat && chat.id === urlChatId) {
      setLocalMessages(chat.messages);
      setActiveChatId(chat.id);
    }
  }, [urlChatId, chat, stopStream, setSelectedCitation]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [localMessages, streamingText]);

  const sendMutation = useMutation({
    mutationFn: async ({
      query,
      filters,
      chatId,
      regenerate,
    }: {
      query: string;
      filters: QueryFilters;
      chatId: string;
      regenerate?: boolean;
    }) => sendQuery(chatId, query, filters, { regenerate }),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['chats'] });
      queryClient.invalidateQueries({ queryKey: ['chat', variables.chatId] });

      // Replace optimistic user message with persisted backend userMessage
      setLocalMessages((prev) => {
        const updated = [...prev];
        if (!variables.regenerate) {
          const lastUserIdx = updated.map((m) => m.role).lastIndexOf('user');
          if (lastUserIdx >= 0) {
            updated[lastUserIdx] = data.userMessage;
          }
        }
        return updated;
      });

      const streamId = data.assistantMessage.id;
      const full = data.assistantMessage.content;
      setStreamingId(streamId);
      setStreamingText('');

      let i = 0;
      const step = Math.max(4, Math.ceil(full.length / 45));
      streamIntervalRef.current = window.setInterval(() => {
        i += step;
        setStreamingText(full.slice(0, i));
        if (i >= full.length) {
          if (streamIntervalRef.current !== null) {
            window.clearInterval(streamIntervalRef.current);
            streamIntervalRef.current = null;
          }
          setStreamingId(null);
          setStreamingText('');
          setLocalMessages((prev) => [...prev, data.assistantMessage]);
        }
      }, 16);
    },
    onError: (err, variables) => {
      toast(
        err instanceof Error ? err.message : 'Failed to get a response. Please try again.',
        'error',
      );
      if (!variables.regenerate) {
        setLocalMessages((prev) => prev.slice(0, -1));
      }
    },
  });

  const handleSend = useCallback(
    async (query: string, filters: QueryFilters) => {
      if (sendMutation.isPending) return;

      let chatId = activeChatId;

      if (!chatId) {
        try {
          const newChat = await createChat();
          chatId = newChat.id;
          setActiveChatId(chatId);
          queryClient.setQueryData(['chat', chatId], newChat);
          navigate(`/chat/${chatId}`, { replace: true });
          queryClient.invalidateQueries({ queryKey: ['chats'] });
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to create chat', 'error');
          return;
        }
      }

      const userMsg: Message = {
        id: generateId(),
        chatId,
        role: 'user',
        content: query,
        timestamp: new Date().toISOString(),
      };

      setLocalMessages((prev) => [...prev, userMsg]);
      sendMutation.mutate({ query, filters, chatId });
    },
    [activeChatId, sendMutation, navigate, queryClient, toast],
  );

  const handleRegenerate = useCallback(
    (query: string) => {
      if (!activeChatId || sendMutation.isPending) return;
      setLocalMessages((prev) => {
        const lastAssistantIdx = prev.map((m) => m.role).lastIndexOf('assistant');
        if (lastAssistantIdx >= 0) {
          return prev.filter((_, idx) => idx !== lastAssistantIdx);
        }
        return prev;
      });
      sendMutation.mutate({ query, filters: {}, chatId: activeChatId, regenerate: true });
    },
    [activeChatId, sendMutation],
  );

  const isPending = sendMutation.isPending;

  const displayMessages = streamingId
    ? [
        ...localMessages,
        {
          id: streamingId,
          chatId: activeChatId ?? 'new',
          role: 'assistant' as const,
          content: streamingText,
          isStreaming: true,
          timestamp: new Date().toISOString(),
        },
      ]
    : localMessages;

  return (
    <div className="flex h-full overflow-hidden relative">
      {/* Left: Chat Sidebar */}
      <div className="hidden lg:flex flex-shrink-0 h-full">
        <ChatSidebar />
      </div>
      <SidebarToggle />

      {/* Center: Chat area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] flex-shrink-0">
          <div className="h-7 w-7 rounded-lg bg-black text-white dark:bg-white dark:text-black border border-neutral-300 dark:border-neutral-700 flex items-center justify-center flex-shrink-0">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {chat?.title ?? (isNew ? 'New Conversation' : 'Loading…')}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {isPending ? 'Generating answer…' : 'AcadIQ — RAG Academic Assistant'}
            </p>
          </div>
          {isPending && <Loader2 className="h-4 w-4 text-[var(--text-primary)] animate-spin flex-shrink-0" />}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto" role="log" aria-label="Chat messages" aria-live="polite">
          {isLoading && urlChatId && localMessages.length === 0 ? (
            <>
              <ChatMessageSkeleton />
              <ChatMessageSkeleton />
            </>
          ) : isError ? (
            <ErrorState
              message="Failed to load this conversation."
              onRetry={refetch}
            />
          ) : displayMessages.length === 0 ? (
            <SuggestedQuestions onSelect={(q) => handleSend(q, {})} />
          ) : (
            <div className="py-4">
              <AnimatePresence initial={false}>
                {displayMessages.map((msg, index) => {
                  const precedingUser = [...displayMessages.slice(0, index)]
                    .reverse()
                    .find((m) => m.role === 'user');
                  const isLastAssistant =
                    msg.role === 'assistant' && index === displayMessages.length - 1;
                  return (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      onRegenerate={
                        isLastAssistant && !msg.isStreaming && precedingUser
                          ? () => handleRegenerate(precedingUser.content)
                          : undefined
                      }
                    />
                  );
                })}
              </AnimatePresence>

              {/* Typing indicator */}
              {isPending && !streamingId && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex gap-3 px-4 py-2"
                >
                  <div className="h-8 w-8 rounded-full bg-black text-white dark:bg-white dark:text-black border border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-xs font-semibold flex-shrink-0">
                    AI
                  </div>
                  <div className="flex items-center gap-1.5 px-4 py-3 rounded-2xl rounded-tl-sm bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-[var(--shadow-sm)]">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="h-2 w-2 rounded-full bg-neutral-400 dark:bg-neutral-500"
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
                        transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input */}
        <InputBar
          onSend={handleSend}
          disabled={isPending}
          placeholder={
            isNew
              ? 'Start by asking a question about your university…'
              : 'Ask a follow-up question…'
          }
        />
      </div>

      {/* Right: Source panel */}
      <div className="hidden lg:flex">
        <SourcePanel messages={displayMessages} />
      </div>
    </div>
  );
}
