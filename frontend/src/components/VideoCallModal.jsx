import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import Avatar from './Avatar';

function formatCallDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function VideoCallModal({
  callSession,
  localStream,
  remoteStream,
  isMuted,
  isCameraOff,
  cameraFacing = 'user',
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onDismissNotice,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
    }
  }, [localStream, callSession?.status, isCameraOff]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream || null;
    }
  }, [remoteStream, callSession?.status]);

  useEffect(() => {
    if (callSession?.status !== 'connected') {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callSession?.status]);

  if (!callSession) return null;

  const { status, callType, peer, notice } = callSession;
  const isVideoCall = callType === 'video';
  const hasRemoteVideo = Boolean(
    remoteStream &&
      remoteStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#03071E]/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-6">
      <div className="card-3d relative w-full max-w-3xl h-[86vh] max-h-[680px] rounded-3xl overflow-hidden bg-gradient-to-br from-[#03071E] via-[#1c0618] to-[#370617] border border-[#E85D04]/40 flex flex-col justify-between text-white">
        {/* Top Bar */}
        <div className="relative z-20 px-5 py-4 bg-gradient-to-b from-black/70 to-transparent flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={peer?.name}
              seed={peer?.email}
              src={peer?.avatar_url}
              size="sm"
              online={status === 'connected'}
            />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold truncate">{peer?.name || 'Contact'}</h3>
              <p className="text-xs font-semibold text-[#FFBA08]">
                {status === 'incoming' &&
                  `Incoming ${isVideoCall ? 'Video' : 'Voice'} Call...`}
                {status === 'calling' && `Calling (${isVideoCall ? 'Video' : 'Voice'})...`}
                {status === 'connecting' && 'Connecting...'}
                {status === 'connected' && formatCallDuration(elapsedSeconds)}
                {status === 'ended' && (notice || 'Call ended')}
              </p>
            </div>
          </div>

          {status === 'ended' && (
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Close call window"
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Center Video / Avatar Stage */}
        <div className="relative flex-1 flex items-center justify-center overflow-hidden">
          {/* Remote Video */}
          {status === 'connected' && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${
                isVideoCall && hasRemoteVideo ? 'block' : 'hidden'
              }`}
            />
          )}

          {/* Fallback / Ringing / Audio Call Avatar Display */}
          {(status !== 'connected' || !isVideoCall || !hasRemoteVideo) && (
            <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
              <div
                className={`p-2 rounded-full ${
                  status === 'incoming' || status === 'calling'
                    ? 'ring-4 ring-[#FFBA08]/60 animate-pulse'
                    : 'ring-2 ring-[#E85D04]/50'
                }`}
              >
                <Avatar
                  name={peer?.name}
                  seed={peer?.email}
                  src={peer?.avatar_url}
                  size="xl"
                />
              </div>

              <h4 className="text-2xl font-extrabold mt-4">{peer?.name}</h4>
              <p className="text-sm text-[#FFBA08] font-semibold mt-1">
                {status === 'incoming' &&
                  `${isVideoCall ? 'Video' : 'Voice'} call from ${peer?.name}`}
                {status === 'calling' && 'Ringing...'}
                {status === 'connecting' && 'Establishing secure peer connection...'}
                {status === 'connected' &&
                  (isVideoCall
                    ? 'Camera paused by contact'
                    : `Voice Call • ${formatCallDuration(elapsedSeconds)}`)}
                {status === 'ended' && (notice || 'Call ended')}
              </p>
            </div>
          )}

          {/* Local Picture-in-Picture Video */}
          {isVideoCall && localStream && !isCameraOff && status !== 'ended' && (
            <div className="absolute bottom-4 right-4 z-20 w-28 sm:w-44 aspect-video rounded-2xl overflow-hidden bg-black border-2 border-[#FFBA08]/70 shadow-2xl">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="relative z-20 px-6 py-5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-center justify-center gap-4">
          {status === 'incoming' ? (
            <>
              <button
                type="button"
                onClick={onReject}
                className="px-6 py-3.5 rounded-full bg-[#D00000] hover:bg-[#9D0208] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-[0_6px_18px_rgba(208,0,0,0.45)] transition cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                Decline
              </button>

              <button
                type="button"
                onClick={onAccept}
                className="px-6 py-3.5 rounded-full bg-[#25d366] hover:bg-[#1ea952] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-[0_6px_18px_rgba(37,211,102,0.45)] transition cursor-pointer"
              >
                {isVideoCall ? <Video className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
                Accept
              </button>
            </>
          ) : status === 'ended' ? (
            <button
              type="button"
              onClick={onDismissNotice}
              className="btn-3d px-6 py-2.5 rounded-full text-white text-sm font-extrabold cursor-pointer"
            >
              Close
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-lg cursor-pointer ${
                  isMuted
                    ? 'bg-[#D00000] text-white'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideoCall && (
                <>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-lg cursor-pointer ${
                      isCameraOff
                        ? 'bg-[#D00000] text-white'
                        : 'bg-white/20 hover:bg-white/30 text-white'
                    }`}
                  >
                    {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>

                  {status !== 'incoming' && (
                    <button
                      type="button"
                      onClick={onFlipCamera}
                      title="Flip camera (Front / Back)"
                      aria-label="Flip camera"
                      className="w-12 h-12 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition shadow-lg cursor-pointer"
                    >
                      <SwitchCamera className="w-5 h-5" />
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={onEnd}
                title="End call"
                aria-label="End call"
                className="w-14 h-14 rounded-full bg-[#D00000] hover:bg-[#9D0208] text-white flex items-center justify-center shadow-[0_6px_20px_rgba(208,0,0,0.55)] transition cursor-pointer"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
