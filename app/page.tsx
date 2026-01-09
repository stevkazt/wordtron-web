"use client"; // Directs Next.js to render this component on the browser (client-side)

import React, { useState, useEffect, useCallback, useRef } from "react";

/** * --- PART 1: TYPES ---
 * Suggestion: Move these to a file named 'types.ts'
 */
interface Dictionary {
  common: string[];   // Words that can be chosen as the target
  complete: string[]; // All valid words allowed for guessing
}

interface UsedLetters {
  [key: string]: string; // Maps a letter (e.g., 'A') to a Tailwind color class
}

/** * --- PART 2: COMPONENTS ---
 * Suggestion: Move this to 'components/Toast.tsx'
 */
const Toast = ({ message, isVisible }: { message: string; isVisible: boolean }) => {
  if (!isVisible) return null;
  
  return (
    // 'fixed': stays in the same place even if the screen could scroll
    // 'left-1/2 transform -translate-x-1/2': classic CSS trick to perfectly center horizontally
    <div className="fixed top-16 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-300">
      <div className="bg-white text-black font-bold px-2 py-2 rounded shadow-xl border border-gray-300">
        {message}
      </div>
    </div>
  );
};

/** * --- PART 3: CONSTANTS ---
 * Suggestion: Move this to 'constants.ts'
 */
const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "DEL"],
];

export default function WordleGame() {
  /**
   * --- STATE MANAGEMENT ---
   * useState: Triggers a re-render of the UI whenever the value changes.
   */
  const [targetWord, setTargetWord] = useState<string>(""); // The secret word
  const [guesses, setGuesses] = useState<string[]>(Array(6).fill("")); // Array of 6 strings for the grid
  const [currentRow, setCurrentRow] = useState<number>(0); // Which row (0-5) the user is on
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing");
  const [dictionary, setDictionary] = useState<Dictionary>({ common: [], complete: [] });
  const [usedLetters, setUsedLetters] = useState<UsedLetters>({}); // Track colors for the physical keyboard
  const [toastMsg, setToastMsg] = useState("");
  const [showToast, setShowToast] = useState(false);
  // NEW: State to track which row is currently shaking
  const [shakingRow, setShakingRow] = useState<number | null>(null);

  /**
   * --- REFS ---
   * useRef: Stores a value that persists without triggering a re-render.
   * We use these to prevent "stale closures" inside our Event Listeners.
   */
  const currentRowRef = useRef(0); // Tracks current row so handleInput knows where to type
  const timerRef = useRef<NodeJS.Timeout | null>(null); // Stores the toast timer so we can reset it
  const guessesRef = useRef<string[]>([]); // Mirror of 'guesses' state for the input logic

  // Keep the Ref in sync with the state
  useEffect(() => {
    guessesRef.current = guesses;
  }, [guesses]);

  /**
   * --- LOGIC FUNCTIONS ---
   * Suggestion: Move these to 'helpers.ts'
   */

  // Shows the toast message and hides it after 2 seconds
  const showMessage = (msg: string) => {
    setToastMsg(msg);
    setShowToast(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setShowToast(false), 2000);
  };

  // Fetch the dictionary from public folder on mount
  useEffect(() => {
    const loadWords = async () => {
      try {
        const response = await fetch("/diccionario.json");
        const data: Dictionary = await response.json();
        setDictionary(data);
        if (data.common.length > 0) {
          const randomWord = data.common[Math.floor(Math.random() * data.common.length)];
          setTargetWord(randomWord.toUpperCase());
        }
      } catch (err) {
        console.error("Failed to load dictionary", err);
      }
    };
    loadWords();
  }, []); // Empty array [] means this runs only ONCE when the app starts

  // The core Wordle algorithm: decides if a letter is Green, Orange, or Gray
  const calculateRowColors = (guess: string, target: string) => {
    const statuses = Array(5).fill("gray");
    const targetChars = target.split("");
    const guessChars = guess.split("");

    // First pass: Find correct positions (Green)
    guessChars.forEach((char, i) => {
      if (char === targetChars[i]) {
        statuses[i] = "green";
        targetChars[i] = ""; // "Consume" the letter so it's not counted again for Orange
      }
    });

    // Second pass: Find wrong positions (Orange)
    guessChars.forEach((char, i) => {
      if (statuses[i] !== "green" && targetChars.includes(char)) {
        statuses[i] = "orange";
        targetChars[targetChars.indexOf(char)] = ""; // Consume it
      }
    });
    return statuses;
  };

  // Updates the color of the keys on the on-screen keyboard
  const updateKeyboard = (guess: string, rowColors: string[]) => {
    setUsedLetters((prev) => {
      const newLetters = { ...prev };
      guess.split("").forEach((char, i) => {
        const colorName = rowColors[i];
        const fullClass = colorName === "green" ? "bg-green-500 text-white" 
                        : colorName === "orange" ? "bg-orange-500 text-white" 
                        : "bg-gray-700 text-white border-none";

        // Logic to ensure Green doesn't get overwritten by Orange or Gray
        const currentColor = newLetters[char];
        if (currentColor?.includes("bg-green-500")) return;
        if (currentColor?.includes("bg-orange-500") && fullClass.includes("bg-gray-700")) return;
        newLetters[char] = fullClass;
      });
      return newLetters;
    });
  };

  // Logic triggered when user hits ENTER
  const validateWord = (guess: string) => {
    // .some(): returns true if at least one item in array matches condition
    const isValid = dictionary.complete.some(w => w.toUpperCase() === guess);
    
    if (!isValid) {
      showMessage("Word not in dictionary");
      // --- NEW LOGIC START ---
      // 1. Trigger shake on the current row
      setShakingRow(currentRowRef.current);
      
      // 2. Stop shaking after 500ms (duration of animation)
      setTimeout(() => setShakingRow(null), 500);

      // 3. IMPORTANT: We removed the logic that erased the word here.
      // The word now stays, allowing the user to backspace manually.
      // --- NEW LOGIC END ---
      return;
    }

    const rowColors = calculateRowColors(guess, targetWord);
    updateKeyboard(guess, rowColors);

    // Update both Ref (for logic) and State (for UI)
    currentRowRef.current += 1;
    setCurrentRow((prev) => prev + 1);

    if (guess === targetWord) {
      setGameState("won");
      setTimeout(() => showMessage("Great Job!"), 600); 
    } else if (currentRowRef.current === 6) {
      setGameState("lost");
      setTimeout(() => showMessage(`The word was: ${targetWord}`), 600);
    }
  };

  // Centralized input handler for both physical and on-screen keys
  // useCallback: memoizes the function so it doesn't change on every render
  const handleInput = useCallback((key: string) => {
    if (gameState !== "playing") return;
    const activeIndex = currentRowRef.current;
    if (activeIndex > 5) return; 

    if (key === "ENTER") {
        const currentGuess = guessesRef.current[activeIndex];
        if (currentGuess && currentGuess.length === 5) {
            validateWord(currentGuess);
        } else {
            showMessage("Not enough letters");
        }
        return;
    }

    setGuesses((prev) => {
      const newGuesses = [...prev];
      const currentGuess = newGuesses[activeIndex];

      // Handle deletion
      if (key === "DEL" || key === "BACKSPACE") {
        newGuesses[activeIndex] = currentGuess.slice(0, -1);
        return newGuesses;
      }

      // Handle single letters (A-Z) using RegEx test
      if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        newGuesses[activeIndex] = currentGuess + key;
        return newGuesses;
      }
      return prev;
    });
  }, [gameState, dictionary, targetWord]);

  // Connect physical keyboard to our logic
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => handleInput(e.key.toUpperCase());
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown); // Cleanup
  }, [handleInput]);

  /**
   * --- RENDER (UI) ---
   */
  return (
    /* 'h-screen': 100% of the viewport height 
      'flex-col': items stack vertically
      'justify-between': puts header at top, keyboard at bottom, board in middle
      'touch-none': prevents mobile zoom/scrolling
    */
    <div className="h-screen w-full bg-gray-900 text-white flex flex-col items-center justify-between py-8 font-sans relative overflow-hidden touch-none">
      <Toast message={toastMsg} isVisible={showToast} />
      
      <header className="flex flex-col items-center gap-2">
        <button 
          onClick={() => window.location.reload()} 
          className="text-xs bg-blue-600 px-3 py-1 rounded hover:bg-blue-500 transition font-bold"
        >
          New Game
        </button>
      </header>

      {/* GAME BOARD SECTION */}
      <div className="flex-grow flex items-center justify-center w-full">
        <div className="grid grid-rows-6 gap-1.5 md:gap-2">
          {guesses.map((guess, rowIndex) => {
            const rowColors = calculateRowColors(guess, targetWord); 
            // check if this specific row is the one that should be shaking
            const isShaking = rowIndex === shakingRow;
            return (
              <div 
                key={rowIndex} 
                // Apply the class conditionally
                className={`flex gap-1.5 md:gap-2 ${isShaking ? "animate-shake" : ""}`}
              >
                {Array(5).fill("").map((_, colIndex) => {
                  const char = guess[colIndex];
                  let boxStyles = "border-gray-600";
                  
                  // Only paint colors for rows the user has already submitted
                  if (rowIndex < currentRow) {
                    const color = rowColors[colIndex];
                    if (color === "green") boxStyles = "bg-green-500 border-green-500 text-white";
                    else if (color === "orange") boxStyles = "bg-orange-500 border-orange-500 text-white";
                    else boxStyles = "bg-gray-700 border-gray-700 text-white";
                  }

                  return (
                    <div 
                      key={colIndex} 
                      className={`w-15 h-15 md:w-14 md:h-14 border-2 flex items-center justify-center text-xl md:text-2xl font-bold uppercase transition-all duration-500 ${boxStyles}`}
                    >
                      {char}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* ON-SCREEN KEYBOARD SECTION */}
      <div className="flex flex-col gap-2 w-full max-w-md px-2 pb-4">
        {KEYBOARD_ROWS.map((row, i) => (
          <div 
            key={i} 
            // CHANGE HERE: Check if it's the middle row (i === 1). 
            // If so, add padding (px-6) to 'squeeze' the keys so they aren't so wide.
            className={`
              flex justify-center gap-1.5
              ${i === 1 ? "px-4" : ""} 
            `}
          >
            {row.map((key) => (
              <button
                key={key}
                onClick={() => handleInput(key)}
                className={`
                  flex-1 h-14 rounded font-bold transition-colors text-lg
                  ${key === "ENTER" || key === "DEL" ? "px-1 text-xs" : ""}
                  ${usedLetters[key] || "bg-gray-500 hover:bg-gray-400"}
                `}
              >
                {key}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}