import React, { useState, useEffect, useRef } from 'react';
import { Send, Paperclip, File, X } from 'lucide-react';

export interface ChatMessage {
  id: string;
  sender: string;
  senderName: string;
  text: string;
  sentAt: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (text: string, file?: File) => void;
  currentUserRole: 'agent' | 'customer';
  sessionId?: string;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  onSendMessage,
  currentUserRole,
  sessionId,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileSizeError, setFileSizeError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() || selectedFile) {
      onSendMessage(inputValue.trim() || (selectedFile ? `📎 ${selectedFile.name}` : ''), selectedFile || undefined);
      setInputValue('');
      setSelectedFile(null);
      setFileSizeError(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (10MB limit)
      if (file.size > 10 * 1024 * 1024) {
        setFileSizeError(true);
        setTimeout(() => setFileSizeError(false), 3000);
        return;
      }
      setSelectedFile(file);
      setFileSizeError(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    // BUG 22 FIX: Clean white UI matching Google Meet style
    <div className="flex flex-col h-full min-h-0 bg-white border-l border-gray-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white">
        <h3 className="font-medium text-gray-900">In-call messages</h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
        {messages.length === 0 ? (
          <div className="text-center text-gray-400 text-sm py-8">
            No messages yet
          </div>
        ) : (
          messages.map((message) => {
            const isCurrentUser = message.sender === currentUserRole;
            return (
              <div
                key={message.id}
                className={`flex ${isCurrentUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2 ${
                    isCurrentUser
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-900 border border-gray-200'
                  }`}
                >
                  <div className="text-xs font-medium mb-1 opacity-75">
                    {message.senderName}
                  </div>
                  <div className="text-sm break-words">{message.text}</div>
                  {message.fileUrl && (
                    <a
                      href={message.fileUrl}
                      download={message.fileName}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-2 mt-2 p-2 rounded-lg ${
                        isCurrentUser ? 'bg-blue-500' : 'bg-white border border-gray-200'
                      }`}
                    >
                      <File className="w-4 h-4" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium truncate">
                          {message.fileName}
                        </div>
                        {message.fileSize && (
                          <div className="text-xs opacity-75">
                            {formatFileSize(message.fileSize)}
                          </div>
                        )}
                      </div>
                    </a>
                  )}
                  <div className="text-xs opacity-75 mt-1">
                    {new Date(message.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* BUG 22 FIX: Input area - always visible with clear styling */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-gray-200 bg-white">
        {fileSizeError && (
          <div className="mb-2 p-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
            File size must be less than 10MB
          </div>
        )}
        {selectedFile && (
          <div className="mb-2 flex items-center gap-2 p-2 bg-gray-50 rounded-lg border border-gray-200">
            <File className="w-4 h-4 text-gray-600" />
            <div className="flex-1 min-w-0">
              <div className="text-sm truncate text-gray-900">{selectedFile.name}</div>
              <div className="text-xs text-gray-500">
                {formatFileSize(selectedFile.size)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 rounded-full hover:bg-gray-100 text-gray-600"
            title="Attach file"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Send a message"
            className="flex-1 px-4 py-3 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() && !selectedFile}
            className={`p-2 rounded-full ${
              inputValue.trim() || selectedFile
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
};
