import { Request, Response } from 'express';
import mongoose from 'mongoose';
import db, { MessageDoc } from '../config/db.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { sendServerError } from '../middleware/errorMiddleware.js';
import { canManageMessage } from '../utils/messagePermissions.js';

const findOwnedMessage = async (
  id: string,
  userId: string | undefined,
  res: Response
): Promise<MessageDoc | null> => {
  if (!userId) {
    res.status(401).json({ success: false, message: 'Please sign in to manage messages.' });
    return null;
  }
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(404).json({ success: false, message: 'Message not found.' });
    return null;
  }

  const message = await db.messages.findById(id);
  if (!message) {
    res.status(404).json({ success: false, message: 'Message not found.' });
    return null;
  }
  if (!canManageMessage(message, userId)) {
    res.status(403).json({ success: false, message: 'You can only manage your own messages.' });
    return null;
  }
  return message;
};

export const getMessages = async (req: Request, res: Response) => {
  try {
    const list = await db.messages.find();
    // Return in chronological order
    const sorted = [...list].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    res.json({
      success: true,
      count: sorted.length,
      messages: sorted,
    });
  } catch (error: any) {
    sendServerError(res, error, 'Message list');
  }
};

export const createMessage = async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { text = '', channel = 'engineering-sync', attachments = [], replyTo } = body;
    if (typeof text !== 'string' || typeof channel !== 'string' || !channel.trim() || channel.length > 80) {
      return res.status(400).json({ success: false, message: 'Enter message text and a valid channel.' });
    }
    if (text.length > 5000) {
      return res.status(400).json({ success: false, message: 'Messages must be 5,000 characters or fewer.' });
    }
    if (!Array.isArray(attachments) || attachments.length > 3) {
      return res.status(400).json({ success: false, message: 'Attach up to 3 files per message.' });
    }
    const attachmentBytes = attachments.reduce((total: number, attachment: any) => {
      return total + (typeof attachment?.url === 'string' ? attachment.url.length : 8_000_001);
    }, 0);
    const validAttachments = attachments.every((attachment: any) => {
      if (
        !attachment ||
        typeof attachment !== 'object' ||
        typeof attachment.id !== 'string' || attachment.id.length > 100 ||
        typeof attachment.name !== 'string' || !attachment.name.trim() || attachment.name.length > 255 ||
        typeof attachment.size !== 'string' || attachment.size.length > 24 ||
        typeof attachment.url !== 'string'
      ) return false;

      const dataUrlPattern = attachment.type === 'image'
        ? /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/i
        : attachment.type === 'pdf'
          ? /^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/i
          : null;
      return Boolean(dataUrlPattern?.test(attachment.url)) && attachment.url.length <= 3_000_000;
    });
    if (!validAttachments || attachmentBytes > 8_000_000) {
      return res.status(400).json({ success: false, message: 'Use PNG, JPEG, GIF, WebP, or PDF files with a combined size under 8 MB.' });
    }
    const hasAttachments = attachments.length > 0;
    if ((!text || !text.trim()) && !hasAttachments) {
      return res.status(400).json({ success: false, message: 'Message text or attachment is required' });
    }

    const user = req.user;
    const cleanText = text ? text.trim() : '';
    let replyDetails: MessageDoc['replyTo'];
    if (replyTo !== undefined) {
      if (!replyTo || typeof replyTo.messageId !== 'string') {
        return res.status(400).json({ success: false, message: 'Choose a valid message to reply to.' });
      }
      const repliedMessage = await db.messages.findById(replyTo.messageId);
      if (!repliedMessage || repliedMessage.channel !== channel) {
        return res.status(404).json({ success: false, message: 'The message you are replying to could not be found.' });
      }
      replyDetails = {
        messageId: repliedMessage._id,
        userName: repliedMessage.userName,
        text: repliedMessage.text || 'Attachment',
      };
    }
    const newMsg = await db.messages.create({
      userId: user?._id || 'anonymous',
      userName: user?.name || 'Engineer',
      userAvatar: user?.avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=eng',
      userRole: user?.role || 'developer',
      text: cleanText,
      channel,
      isAiResponse: false,
      attachments: hasAttachments ? attachments : [],
      ...(replyDetails ? { replyTo: replyDetails } : {}),
    });

    // Check if a specific team member was @mentioned
    const allUsers = await db.users.find();
    const lower = cleanText.toLowerCase();
    for (const member of allUsers) {
      const firstName = member.name.split(' ')[0].toLowerCase();
      if (
        lower.includes(`@${firstName}`) ||
        lower.includes(`@${member.name.toLowerCase()}`)
      ) {
        // If mentioned member is not the current sender, post a realistic quick acknowledgment in chatbox
        if (member._id !== user?._id) {
          setTimeout(async () => {
            let replyText = `Thanks @${(user?.name || 'Alex').split(' ')[0]}, I'm looking into this right now and will update the sprint board shortly.`;
            if (member.role === 'qa') {
              replyText = `Got it @${(user?.name || 'Alex').split(' ')[0]}! Running the E2E regression suite on staging now.`;
            } else if (member.role === 'lead') {
              replyText = `Ack @${(user?.name || 'Alex').split(' ')[0]} — I'll review the PR and check the database query plan.`;
            }
            await db.messages.create({
              userId: member._id,
              userName: member.name,
              userAvatar: member.avatar,
              userRole: member.role,
              text: replyText,
              channel,
              isAiResponse: false,
            });
          }, 900);
        }
        break;
      }
    }

    res.status(201).json({
      success: true,
      message: newMsg,
    });
  } catch (error: any) {
    sendServerError(res, error, 'Message create');
  }
};

export const updateMessage = async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Enter message text with 5,000 characters or fewer.',
      });
    }

    const message = await findOwnedMessage(req.params.id, req.user?._id, res);
    if (!message) return;

    const updated = await db.messages.findByIdAndUpdate(message._id, { text }, { new: true });
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }
    return res.json({ success: true, message: updated });
  } catch (error: any) {
    sendServerError(res, error, 'Message update');
  }
};

export const deleteMessage = async (req: AuthRequest, res: Response) => {
  try {
    const message = await findOwnedMessage(req.params.id, req.user?._id, res);
    if (!message) return;

    const deleted = await db.messages.findByIdAndDelete(message._id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }
    return res.json({ success: true, message: deleted });
  } catch (error: any) {
    sendServerError(res, error, 'Message delete');
  }
};
