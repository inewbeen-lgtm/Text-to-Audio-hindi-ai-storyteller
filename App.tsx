import React, { useState, useCallback, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';

import { generateSingleSpeakerAudio, generateMultiSpeakerAudio } from './services/geminiService';
import { decodeBase64Audio, mixAudio, bufferToWave, fileToArrayBuffer, concatenateAudioBuffers } from './utils/audioUtils';
import { DEFAULT_STORY_TEXT, DEFAULT_MULTI_SPEAKER_TEXT, HINDI_VOICES } from './constants';
import type { VoiceOption, Speaker } from './types';
import Loader from './components/Loader';
import { MusicIcon, SpeakerIcon, UploadIcon, WarningIcon, PlusIcon, TrashIcon } from './components/Icons';


/**
 * Extracts unique speaker names from a script based on the "Speaker: Dialogue" format.
 * @param script The full text of the conversation script.
 * @returns An array of unique speaker names found in the script.
 */
const extractSpeakersFromText = (script: string): string[] => {
  const speakerRegex = /(?:^|\n)\s*([^:\n]+?)\s*:/g;
  const matches = script.matchAll(speakerRegex);
  const speakerNames = new Set<string>();
  for (const match of matches) {
    if (match[1]) {
      speakerNames.add(match[1].trim());
    }
  }
  return Array.from(speakerNames);
};

export default function App() {
  const [text, setText] = useState<string>(DEFAULT_STORY_TEXT);
  const [mode, setMode] = useState<'single' | 'multi'>('single');
  
  // Single speaker state
  const [selectedVoice, setSelectedVoice] = useState<string>(HINDI_VOICES[0].value);
  const [styleInstruction, setStyleInstruction] = useState<string>('');

  // Multi speaker state
  const [speakers, setSpeakers] = useState<Speaker[]>([
    { id: 1, name: 'आरव', voice: HINDI_VOICES[0].value },
    { id: 2, name: 'तारा', voice: HINDI_VOICES[1].value },
  ]);
  const nextId = useRef(3);


  // Common state
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicVolume, setMusicVolume] = useState<number>(0.15);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (newMode: 'single' | 'multi') => {
    setMode(newMode);
    setError(null);
    if (newMode === 'single') {
      setText(DEFAULT_STORY_TEXT);
    } else {
      setText(DEFAULT_MULTI_SPEAKER_TEXT);
    }
  };

  const handleMusicFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && (file.type === 'audio/mpeg' || file.type === 'audio/wav')) {
      setMusicFile(file);
      setError(null);
    } else {
      setMusicFile(null);
      setError('Please upload a valid MP3 or WAV file.');
    }
  };

  const addSpeaker = () => {
    const newSpeaker: Speaker = {
      id: nextId.current,
      name: `Speaker ${nextId.current}`,
      voice: HINDI_VOICES[(speakers.length) % HINDI_VOICES.length].value,
    };
    setSpeakers([...speakers, newSpeaker]);
    nextId.current += 1;
  };

  const removeSpeaker = (idToRemove: number) => {
    setSpeakers(speakers.filter(s => s.id !== idToRemove));
  };
  
  const updateSpeaker = (id: number, field: 'name' | 'voice', value: string) => {
    setSpeakers(prev =>
      prev.map(sp => (sp.id === id ? { ...sp, [field]: value } : sp))
    );
  };
  
  const handleGenerateAudio = useCallback(async () => {
    if (!text.trim()) {
      setError('Please enter some text to generate audio.');
      return;
    }
    // Multi-speaker specific validation
    if (mode === 'multi') {
      if (speakers.length === 0) {
        setError('Please configure at least one speaker.');
        return;
      }
      const speakerNames = new Set(speakers.map(s => s.name.trim()));
      if (speakerNames.size !== speakers.length) {
        setError('Each speaker must have a unique name.');
        return;
      }
      if (Array.from(speakerNames).some(name => name === '')) {
        setError('Speaker names cannot be empty.');
        return;
      }
      const speakersInScript = extractSpeakersFromText(text);
      const unconfiguredSpeakers = speakersInScript.filter(name => !speakerNames.has(name));
      if (unconfiguredSpeakers.length > 0) {
        setError(`The following speakers in your script are not configured: ${unconfiguredSpeakers.join(', ')}`);
        return;
      }
    }

    setIsLoading(true);
    setError(null);
    setGeneratedAudioUrl(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      let narrationBuffer: AudioBuffer;

      if (mode === 'single') {
        const base64Audio = await generateSingleSpeakerAudio(ai, text, selectedVoice, styleInstruction);
        narrationBuffer = await decodeBase64Audio(base64Audio);
      } else {
        const base64Chunks = await generateMultiSpeakerAudio(ai, text, speakers);
        const audioBuffers = await Promise.all(base64Chunks.map(chunk => decodeBase64Audio(chunk)));
        narrationBuffer = concatenateAudioBuffers(audioBuffers);
      }
      
      let finalBuffer = narrationBuffer;

      if (musicFile) {
        const musicArrayBuffer = await fileToArrayBuffer(musicFile);
        const tempAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const musicBuffer = await tempAudioContext.decodeAudioData(musicArrayBuffer);
        finalBuffer = await mixAudio(narrationBuffer, musicBuffer, musicVolume);
      }
      
      const wavBlob = bufferToWave(finalBuffer);
      const url = URL.createObjectURL(wavBlob);
      setGeneratedAudioUrl(url);

    } catch (e: any) {
      console.error(e);
      setError(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  }, [text, selectedVoice, musicFile, musicVolume, mode, styleInstruction, speakers]);

  const isMultiModeInvalid = mode === 'multi' && speakers.length === 0;

  return (
    <div className="min-h-screen bg-slate-900 font-sans p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-indigo-500">
            Hindi AI Storyteller
          </h1>
          <p className="mt-2 text-lg text-slate-400">
            Craft beautiful audio stories from your text with background music.
          </p>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-slate-800/50 rounded-xl p-6 shadow-lg border border-slate-700">
            <h2 className="text-2xl font-semibold mb-4 text-sky-300">1. Create Your Story</h2>
            
            <div className="space-y-6">
              {/* Mode Toggle */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Generation Mode</label>
                <div className="flex items-center bg-slate-900 border border-slate-600 rounded-lg p-1">
                  <button 
                    onClick={() => switchMode('single')}
                    className={`flex-1 py-2 px-4 text-sm font-semibold rounded-md transition-colors duration-200 ${mode === 'single' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                  >Single Speaker</button>
                  <button 
                    onClick={() => switchMode('multi')}
                    className={`flex-1 py-2 px-4 text-sm font-semibold rounded-md transition-colors duration-200 ${mode === 'multi' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                  >Multi Speaker</button>
                </div>
              </div>

              <div>
                <label htmlFor="story-text" className="block text-sm font-medium text-slate-300 mb-2">
                  {mode === 'single' ? 'Story Text' : 'Conversation Script'} (in Hindi)
                </label>
                <textarea
                  id="story-text"
                  rows={10}
                  className="w-full bg-slate-900 border border-slate-600 rounded-md p-3 text-slate-200 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition duration-200 resize-y"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={mode === 'single' ? "Enter your story here..." : "Enter your script, e.g., 'आरव: नमस्ते!'"}
                />
              </div>

              {/* Single Speaker Controls */}
              {mode === 'single' && (
                <>
                  <div>
                    <label htmlFor="style-instruction" className="block text-sm font-medium text-slate-300 mb-2">
                      Style Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      id="style-instruction"
                      className="w-full bg-slate-900 border border-slate-600 rounded-md p-3 text-slate-200 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition duration-200"
                      value={styleInstruction}
                      onChange={(e) => setStyleInstruction(e.target.value)}
                      placeholder="e.g., Say cheerfully, Whisper softly"
                    />
                  </div>
                  <div>
                    <label htmlFor="voice-select" className="block text-sm font-medium text-slate-300 mb-2">
                      Select AI Voice
                    </label>
                    <select
                      id="voice-select"
                      className="w-full bg-slate-900 border border-slate-600 rounded-md p-3 text-slate-200 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition duration-200"
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                    >
                      {HINDI_VOICES.map((voice: VoiceOption) => (
                        <option key={voice.value} value={voice.value}>
                          {voice.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Multi Speaker Controls */}
              {mode === 'multi' && (
                <div className="bg-slate-900/70 p-4 rounded-lg border border-slate-700">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-semibold text-slate-200">Configure Speakers</h3>
                    <button 
                      onClick={addSpeaker}
                      className="flex items-center gap-1 text-sm bg-sky-600 hover:bg-sky-500 text-white font-semibold py-1 px-3 rounded-md transition-colors"
                    >
                      <PlusIcon /> Add
                    </button>
                  </div>
                  <div className="space-y-3">
                    {speakers.map((speaker) => (
                      <div key={speaker.id} className="grid grid-cols-[1fr,1fr,auto] gap-2 items-center">
                        <input
                          type="text"
                          aria-label={`Speaker Name for ID ${speaker.id}`}
                          value={speaker.name}
                          onChange={(e) => updateSpeaker(speaker.id, 'name', e.target.value)}
                          placeholder="Speaker Name"
                          className="bg-slate-800 border border-slate-600 rounded-md p-2 text-sm text-slate-200 focus:ring-1 focus:ring-sky-500"
                        />
                        <select
                          aria-label={`Voice for ${speaker.name}`}
                          value={speaker.voice}
                          onChange={(e) => updateSpeaker(speaker.id, 'voice', e.target.value)}
                          className="bg-slate-800 border border-slate-600 rounded-md p-2 text-sm text-slate-200 focus:ring-1 focus:ring-sky-500"
                        >
                          {HINDI_VOICES.map((v) => <option key={v.value} value={v.value}>{v.name}</option>)}
                        </select>
                        <button 
                          onClick={() => removeSpeaker(speaker.id)}
                          aria-label={`Remove ${speaker.name}`}
                          className="text-slate-500 hover:text-red-400 transition-colors p-1"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    ))}
                  </div>
                  {speakers.length === 0 && (
                    <div className="text-center py-3 px-2 bg-slate-800/50 rounded-md mt-2">
                      <p className="text-sm text-slate-500">
                        Please add at least one speaker.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-slate-900/70 p-4 rounded-lg border border-slate-700">
                 <h3 className="font-semibold text-slate-200 flex items-center gap-2"><MusicIcon /> Add Background Music (Optional)</h3>
                 <div className="mt-4">
                  <label htmlFor="music-upload" className="relative cursor-pointer bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-2 px-4 rounded-md inline-flex items-center transition-colors duration-200">
                     <UploadIcon />
                     <span className="ml-2">{musicFile ? 'Change Music' : 'Upload MP3/WAV'}</span>
                  </label>
                  <input id="music-upload" type="file" accept="audio/mpeg,audio/wav" className="hidden" onChange={handleMusicFileChange} />
                  {musicFile && <p className="text-sm text-slate-400 mt-2">Selected: {musicFile.name}</p>}
                 </div>
                 {musicFile && (
                   <div className="mt-4">
                      <label htmlFor="music-volume" className="block text-sm font-medium text-slate-300 mb-2">Music Volume</label>
                      <input 
                        type="range"
                        id="music-volume"
                        min="0"
                        max="1"
                        step="0.01"
                        value={musicVolume}
                        onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                        className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
                      />
                   </div>
                 )}
              </div>
            </div>

            <div className="mt-8">
              <button
                onClick={handleGenerateAudio}
                disabled={isLoading || isMultiModeInvalid}
                className="w-full bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed transform hover:scale-105"
              >
                {isLoading ? <Loader /> : <SpeakerIcon />}
                <span className="ml-2">
                  {isLoading ? 'Generating Audio...' : 'Generate Audio Story'}
                </span>
              </button>
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl p-6 shadow-lg border border-slate-700 flex flex-col items-center justify-center min-h-[300px]">
            <h2 className="text-2xl font-semibold mb-4 text-sky-300 self-start">2. Listen to Your Story</h2>
            <div className="flex-grow w-full flex items-center justify-center">
              {isLoading ? (
                  <div className="text-center">
                    <Loader size="lg" />
                    <p className="mt-4 text-slate-400">AI is crafting your story, please wait...</p>
                    <p className="text-sm text-slate-500 mt-2">This may take a moment, especially for long conversations.</p>
                  </div>
              ) : error ? (
                <div className="text-center bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-lg">
                  <WarningIcon />
                  <p className="font-semibold mt-2">Error</p>
                  <p className="text-sm">{error}</p>
                </div>
              ) : generatedAudioUrl ? (
                <div className="w-full">
                  <audio controls src={generatedAudioUrl} className="w-full">
                    Your browser does not support the audio element.
                  </audio>
                </div>
              ) : (
                <div className="text-center text-slate-500">
                  <p>Your generated audio story will appear here.</p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}