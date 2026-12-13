import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import {DevSupport} from "@react-buddy/ide-toolbox";
import {ComponentPreviews, useInitial} from "./dev/index.js";
import { DndContext, closestCenter, MouseSensor, TouchSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core';

// Mouse: a small drag distance, so plain clicks still select and move cubes.
// Touch: press and hold briefly, so a swipe still scrolls the board.
const DndProvider = ({ children }) => {
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
        useSensor(KeyboardSensor)
    );
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter}>
            {children}
        </DndContext>
    );
};

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <DndProvider>
            {import.meta.env.DEV ? (
                <DevSupport ComponentPreviews={ComponentPreviews}
                            useInitialHook={useInitial}
                >
                    <App/>
                </DevSupport>
            ) : (
                <App/>
            )}
        </DndProvider>
    </React.StrictMode>,
)
