import { useState, useRef, useEffect } from "react";
import Waveform from "./Waveform";
import type { VoiceCommandResponse } from "../types";

interface VoiceInteractionProps {
  onCheck: () => void;
  onCommandComplete?: () => void;
}

const VoiceInteraction = ({ onCheck, onCommandComplete }: VoiceInteractionProps) => {
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [transcript, setTranscript] = useState("Listening...");
  const [voiceReply, setVoiceReply] = useState("");
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  
  // Modal states
  const [resolvingAmbiguity, setResolvingAmbiguity] = useState<any>(null);
  const [confirmingNewCustomer, setConfirmingNewCustomer] = useState<any>(null);
  const [incompleteInfo, setIncompleteInfo] = useState(false);
  const [correctionInput, setCorrectionInput] = useState("");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const startListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setAudioStream(stream);
      audioChunksRef.current = [];

      // Check supported mime types
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
      }

      const mr = new MediaRecorder(stream, { mimeType });
      
      mr.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mr.onstop = async () => {
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
        setAudioStream(null);
        
        // Ensure we have data
        if (audioChunksRef.current.length === 0) {
            setTranscript("No audio recorded.");
            return;
        }

        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        await processAudio(audioBlob);
      };

      mr.start();
      mediaRecorderRef.current = mr;
      setListening(true);
      setTranscript("Listening...");
      setVoiceReply("");
      setIncompleteInfo(false);
    } catch (err) {
      console.error(err);
      alert("Microphone access denied or error starting recording.");
      onCheck();
    }
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      setListening(false);
    }
  };

  const processAudio = async (blob: Blob) => {
    setProcessing(true);
    setTranscript("Processing voice command...");
    
    const formData = new FormData();
    // The filename 'recording.webm' is important
    formData.append("file", blob, "recording.webm"); 

    try {
      const response = await fetch("http://localhost:8000/api/v1/voice-command", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        // Try to parse error details
        try {
          const errData = await response.json();
          if (errData.detail) {
            throw new Error(errData.detail);
          }
        } catch (e) {
          // If parsing fails, fall through to generic error
          if (e instanceof Error && e.message !== "Unexpected end of JSON input") {
             throw e; 
          }
        }
        throw new Error("API Request failed");
      }

      const data: VoiceCommandResponse = await response.json();
      
      if (data.status === "success") {
        setTranscript(data.transcript || "Command processed");
        setVoiceReply(data.voice_reply || "Done.");

        if (data.audio_base64) {
          try {
            const audio = new Audio(`data:audio/wav;base64,${data.audio_base64}`);
            await audio.play();
          } catch (e) {
            console.error("Error playing audio response", e);
          }
        }

        if (onCommandComplete) {
          onCommandComplete();
        }
        // Here you could handle data.intent or data.data for app integration
      } else if (data.status === "requires_confirmation") {
        setTranscript(data.transcript || "Please confirm");
        setVoiceReply(data.voice_reply || "");
        
        if (data.audio_base64) {
           try {
             const audio = new Audio(`data:audio/wav;base64,${data.audio_base64}`);
             await audio.play();
           } catch (e) {
             console.error("Error playing audio response", e);
           }
        }

        // Handle intent whether it is at root or inside data object
        // Prioritize inner intent from data object if present (e.g. for requires_confirmation)
        const intentToCheck = (data.data && data.data.intent) || data.intent;

        if (intentToCheck === "resolve_ambiguity") {
            setResolvingAmbiguity(data.data);
            setCorrectionInput(data.data.transcribed_name || data.data.new_customer_option || "");
        } else if (intentToCheck === "confirm_new_customer") {
            setConfirmingNewCustomer(data.data);
            setCorrectionInput(data.data.new_customer_name || "");
        }

      } else if (data.status === "incomplete_info") {
         setTranscript(data.transcript || "Information missing");
         setVoiceReply(data.voice_reply || "Please provide more details.");
         setIncompleteInfo(true);

         if (data.audio_base64) {
           try {
             const audio = new Audio(`data:audio/wav;base64,${data.audio_base64}`);
             await audio.play();
           } catch (e) {
             console.error("Error playing audio response", e);
           }
         }
      } else {
        setTranscript("Sorry, I didn't understand that.");
        setVoiceReply("Please try again.");
      }

    } catch (error: any) {
      console.error("Voice command error:", error);
      if (error.message === "Failed to transcribe audio") {
         setTranscript("Could not hear you");
         setVoiceReply("Please speak louder or try again.");
      } else {
         setTranscript("Something went wrong");
         setVoiceReply(error.message || "Connection error. Please try again.");
      }
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    startListening();
    
    // Cleanup function
    return () => {
      // If component unmounts mid-recording, stop it safely
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.onstop = null; 
        mediaRecorderRef.current.stop();
      }
      if (audioStream) {
        // @ts-ignore - Check just in case
        if (audioStream.getTracks) {
          audioStream.getTracks().forEach(track => track.stop());
        }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-[100] bg-black/50 transition-opacity duration-300"
        onClick={() => {
            if (!processing) onCheck();
        }}
      />
      
      {/* Bottom Sheet */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-[101] bg-white rounded-t-[32px] p-8 pb-10 animate-slide-up shadow-2xl flex flex-col items-center">
        {/* Handle */}
        <div className="w-12 h-1.5 bg-gray-200 rounded-full mb-8" />
        
        {/* Waveform Visualization (Only when listening) */}
        <div className="w-full mb-6 flex justify-center py-4 h-16 items-center">
           {listening ? (
             <Waveform stream={audioStream} />
           ) : processing ? (
             <div className="w-10 h-10 border-4 border-gray-200 border-t-paytm-cyan rounded-full animate-spin"></div>
           ) : (
             <div className="text-4xl">
                 {/* Success/Status Icon */}
                 {voiceReply ? "✅" : "🎤"}
             </div>
           )}
        </div>

        {/* Text Area */}
        <div className="text-center w-full mb-8">
          <div className="text-xl font-bold text-gray-800 mb-2 transition-all">
            {transcript}
          </div>
          <p className="text-gray-500 text-sm h-5">
             {voiceReply || (listening ? "Speak now..." : processing ? "Thinking..." : "Tap below to close")}
          </p>
        </div>

        {/* Action Button */}
        <div className="w-full flex justify-center">
            {listening ? (
                <button 
                    onClick={stopListening}
                    className="bg-red-500 text-white rounded-full p-4 hover:bg-red-600 transition shadow-lg flex items-center gap-2 px-8 font-semibold"
                >
                    <div className="w-3 h-3 bg-white rounded-sm"></div>
                    Stop Listening
                </button>
            ) : (
                !(resolvingAmbiguity || confirmingNewCustomer) && (
                  incompleteInfo ? (
                     <button 
                        onClick={startListening}
                        className="bg-paytm-cyan text-white rounded-full py-3 px-10 font-semibold hover:bg-cyan-600 transition flex items-center gap-2 animate-pulse"
                     >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                           <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                           <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                        </svg>
                        Reply
                     </button>
                  ) : (
                    <button 
                        onClick={onCheck}
                        className="bg-gray-900 text-white rounded-full py-3 px-10 font-semibold hover:bg-gray-800 transition"
                    >
                        {processing ? "Cancel" : "Done"}
                    </button>
                  )
                )
            )}
        </div>

        {/* Modal Logic */}
        {resolvingAmbiguity && (
           <div className="w-full mt-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
             <h3 className="text-gray-900 font-bold mb-3 text-center">Confirm Transaction</h3>
             
             {/* Editable Input */}
             <div className="mb-4">
               <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Customer Name</label>
               <input 
                 type="text" 
                 value={correctionInput}
                 onChange={(e) => setCorrectionInput(e.target.value)}
                 className="w-full p-3 rounded-lg border border-gray-300 font-bold text-gray-800 focus:ring-2 focus:ring-paytm-cyan outline-none"
               />
             </div>

             {/* Suggestions Title */}
             {resolvingAmbiguity.candidates && resolvingAmbiguity.candidates.length > 0 && (
                <div className="text-xs font-semibold text-gray-500 mb-2">SUGGESTIONS</div>
             )}

             {/* Suggestions List */}
             <div className="flex flex-col gap-2 mb-4">
                {resolvingAmbiguity.candidates?.map((candidate: any) => (
                   <button 
                     key={candidate.id}
                     className="bg-white border hover:bg-green-50 hover:border-green-200 text-gray-800 py-3 px-4 rounded-lg font-medium shadow-sm active:scale-[0.98] transition-all flex justify-between items-center group"
                     onClick={async () => {
                        // Select Existing Candidate
                        try {
                           setProcessing(true);
                           setTranscript(`Selected ${candidate.name}`);
                           
                           const payload = {
                               customer_id: candidate.id,
                               amount: resolvingAmbiguity.draft_amount,
                               type: resolvingAmbiguity.draft_type
                           };

                           const response = await fetch("http://localhost:8000/api/v1/transactions", {
                               method: "POST",
                               headers: { "Content-Type": "application/json" },
                               body: JSON.stringify(payload)
                           });
                           
                           if (response.ok) {
                             if (onCommandComplete) onCommandComplete();
                             setTimeout(onCheck, 800);
                           } else {
                             setTranscript("Error saving transaction");
                             setProcessing(false);
                           }
                        } catch (e) {
                           console.error(e);
                           setProcessing(false);
                        }
                     }}
                   >
                     <div className="flex items-center gap-2">
                         <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-600">
                             {candidate.name.charAt(0)}
                         </div>
                         <span>{candidate.name}</span>
                     </div>
                     {candidate.score && <span className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded-full group-hover:bg-green-100 group-hover:text-green-700">{candidate.score}% Match</span>}
                   </button>
                ))}
            </div>

            {/* Create New using Input Value */}
             <button
                className="w-full bg-paytm-navy text-white py-3.5 px-4 rounded-xl font-bold shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                onClick={async () => {
                     if (!correctionInput.trim()) return;
                     
                     // Create New Customer Quote
                     try {
                        setProcessing(true);
                        setTranscript("Creating & Saving...");
                        
                        const payload = {
                            name: correctionInput,
                            amount: resolvingAmbiguity.draft_amount,
                            type: resolvingAmbiguity.draft_type
                        };

                        const response = await fetch("http://localhost:8000/api/v1/transactions/new-customer", {
                           method: "POST",
                           headers: { "Content-Type": "application/json" },
                           body: JSON.stringify(payload)
                        });

                        if (response.ok) {
                            if (onCommandComplete) onCommandComplete();
                            setTimeout(onCheck, 800);
                        } else {
                            setTranscript("Failed to create");
                            setProcessing(false);
                        }
                     } catch (e) {
                        console.error(e);
                        setTranscript("Error");
                        setProcessing(false);
                     }
                }}
             >
                <div className="flex items-center gap-2">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    <span>Create New: "{correctionInput}"</span>
                </div>
             </button>
           </div>
        )}

        {confirmingNewCustomer && (
            <div className="w-full mt-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                <h3 className="text-gray-900 font-bold mb-3 text-center">Create New Customer</h3>
                
                {/* Input Field (Crucial) */}
                <div className="mb-4">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Customer Name</label>
                  <input 
                    type="text" 
                    value={correctionInput}
                    onChange={(e) => setCorrectionInput(e.target.value)}
                    className="w-full p-3 rounded-lg border border-gray-300 font-bold text-gray-800 focus:ring-2 focus:ring-paytm-cyan outline-none"
                    placeholder="Enter Name"
                  />
                </div>

                {/* Suggestions (If any) */}
                {confirmingNewCustomer.candidates && confirmingNewCustomer.candidates.length > 0 && (
                   <div className="mb-4">
                      <div className="text-xs font-semibold text-gray-500 mb-2">DID YOU MEAN?</div>
                      <div className="flex flex-wrap gap-2">
                         {confirmingNewCustomer.candidates.map((candidate: any) => (
                            <button
                                key={candidate.id}
                                className="bg-white border text-gray-700 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-green-50 hover:border-green-200 active:scale-95 transition-all"
                                onClick={async () => {
                                    // Use Existing Customer
                                    try {
                                       setProcessing(true);
                                       setTranscript(`Selected ${candidate.name}`);
                                       
                                       const payload = {
                                           customer_id: candidate.id,
                                           amount: confirmingNewCustomer.draft_amount,
                                           type: confirmingNewCustomer.draft_type
                                       };
            
                                       const response = await fetch("http://localhost:8000/api/v1/transactions", {
                                           method: "POST",
                                           headers: { "Content-Type": "application/json" },
                                           body: JSON.stringify(payload)
                                       });
                                       
                                       if (response.ok) {
                                         if (onCommandComplete) onCommandComplete();
                                         setTimeout(onCheck, 800);
                                       } else {
                                         setTranscript("Error saving transaction");
                                         setProcessing(false);
                                       }
                                    } catch (e) {
                                       console.error(e);
                                       setProcessing(false);
                                    }
                                }}
                            >
                                {candidate.name}
                            </button>
                         ))}
                      </div>
                   </div>
                )}
                
                {/* Submit Button */}
                <button
                  className="w-full bg-paytm-navy text-white py-3.5 rounded-xl font-bold text-lg shadow-md active:scale-[0.98] transition-all mb-2 flex justify-center items-center gap-2"
                  onClick={async () => {
                     if (!correctionInput.trim()) return;

                     try {
                        setProcessing(true);
                        const payload = { 
                            name: correctionInput,
                            amount: confirmingNewCustomer.draft_amount,
                            type: confirmingNewCustomer.draft_type,
                            mode: "cash"
                        };

                        const response = await fetch("http://localhost:8000/api/v1/transactions/new-customer", {
                           method: "POST",
                           headers: { "Content-Type": "application/json" },
                           body: JSON.stringify(payload)
                        });
                        
                        if (response.ok) {
                            setTranscript("Saved successfully");
                            if (onCommandComplete) onCommandComplete();
                            setTimeout(onCheck, 1000);
                        } else {
                            setTranscript("Failed to create");
                        }
                     } catch (e) {
                         console.error(e);
                         setTranscript("Error");
                     } finally {
                         setProcessing(false);
                     }
                  }}
                >
                  Save & Add Transaction
                </button>
                
                 <button
                  className="w-full text-red-500 py-3 font-semibold text-sm hover:underline"
                  onClick={() => {
                      setConfirmingNewCustomer(null);
                      setTranscript("Cancelled");
                      setTimeout(onCheck, 500);
                  }}
                >
                  Cancel
                </button>
            </div>
        )}
      </div>
    </>
  );
};

export default VoiceInteraction;
