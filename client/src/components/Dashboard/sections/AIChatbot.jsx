import React, { useState, useRef, useEffect } from 'react';
import { FiSend, FiPaperclip, FiMoreVertical, FiTrash2, FiCopy, FiCheck } from 'react-icons/fi';
import { HiOutlineSparkles, HiOutlineLightBulb, HiOutlineDocumentText, HiOutlineBriefcase, HiOutlineAcademicCap } from 'react-icons/hi';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../../utils/api';
import './AIChatbot.css';

const quickPrompts = [
  { icon: <HiOutlineDocumentText />, label: 'Review my resume', prompt: 'Can you review my resume and suggest improvements?' },
  { icon: <HiOutlineBriefcase />, label: 'Interview tips', prompt: 'Give me top tips for a software engineering interview.' },
  { icon: <HiOutlineAcademicCap />, label: 'Learning path', prompt: 'Suggest a learning path for becoming a full-stack developer.' },
  { icon: <HiOutlineLightBulb />, label: 'Career advice', prompt: 'What career paths are best for someone skilled in React and Node.js?' },
];

function createWelcomeMessage() {
  return {
    id: Date.now(),
    role: 'assistant',
    content: "Hello! 👋 I'm your AI Career Coach. I can help you with resume reviews, interview preparation, career advice, learning paths, and much more. What would you like to work on today?",
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

export default function AIChatbot() {
  const [messages, setMessages] = useState(() => [createWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  const sendMessage = async (text) => {
    if (!text.trim()) return;
    const userMsg = {
      id: Date.now(),
      role: 'user',
      content: text.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setTyping(true);

    try {
      const res = await api.post('/chat/message', { content: text.trim(), sessionId });
      if (res.sessionId) setSessionId(res.sessionId);
      const aiMsg = {
        id: res.aiMessage._id,
        role: 'assistant',
        content: res.aiMessage.content,
        time: new Date(res.aiMessage.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const errMsg = {
        id: Date.now() + 1,
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setTyping(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleCopy = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearChat = async () => {
    if (sessionId) {
      try { await api.delete(`/chat/${sessionId}`); } catch (err) { /* ignore */ }
    }
    setMessages([createWelcomeMessage()]);
    setSessionId(null);
  };

  return (
    <div className="ac-section">
      {/* Header */}
      <div className="ac-header">
        <div className="ac-header-left">
          <div className="ac-header-icon">
            <HiOutlineSparkles />
          </div>
          <div>
            <h2>AI Career Coach</h2>
            <p>Your personal career assistant — ask anything</p>
          </div>
        </div>
        <div className="ac-header-actions">
          <span className="ac-status-dot" />
          <span className="ac-status-text">Online</span>
          <button className="ac-clear-btn" onClick={clearChat} title="Clear chat">
            <FiTrash2 />
          </button>
        </div>
      </div>

      {/* Chat Container */}
      <div className="ac-chat-container">
        {/* Messages */}
        <div className="ac-messages">
          <AnimatePresence>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                className={`ac-msg ${msg.role}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {msg.role === 'assistant' && (
                  <div className="ac-msg-avatar">
                    <HiOutlineSparkles />
                  </div>
                )}
                <div className="ac-msg-content">
                  <div className="ac-msg-bubble" dangerouslySetInnerHTML={{
                    __html: msg.content
                      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                      .replace(/\n/g, '<br/>')
                      .replace(/• /g, '&bull; ')
                  }} />
                  <div className="ac-msg-meta">
                    <span className="ac-msg-time">{msg.time}</span>
                    {msg.role === 'assistant' && (
                      <button
                        className="ac-copy-btn"
                        onClick={() => handleCopy(msg.id, msg.content)}
                      >
                        {copiedId === msg.id ? <FiCheck /> : <FiCopy />}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Typing indicator */}
          {typing && (
            <motion.div
              className="ac-msg assistant"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="ac-msg-avatar">
                <HiOutlineSparkles />
              </div>
              <div className="ac-msg-content">
                <div className="ac-typing">
                  <span /><span /><span />
                </div>
              </div>
            </motion.div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick prompts */}
        {messages.length <= 1 && (
          <div className="ac-quick-prompts">
            {quickPrompts.map((qp, i) => (
              <button
                key={i}
                className="ac-quick-btn"
                onClick={() => sendMessage(qp.prompt)}
              >
                <span className="ac-quick-icon">{qp.icon}</span>
                {qp.label}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <form className="ac-input-area" onSubmit={handleSubmit}>
          <button type="button" className="ac-attach-btn" title="Attach file">
            <FiPaperclip />
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask me anything about your career..."
            className="ac-input"
            disabled={typing}
          />
          <button
            type="submit"
            className="ac-send-btn"
            disabled={!input.trim() || typing}
          >
            <FiSend />
          </button>
        </form>
      </div>
    </div>
  );
}
