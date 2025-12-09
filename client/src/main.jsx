import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import {DevSupport} from "@react-buddy/ide-toolbox";
import {ComponentPreviews, useInitial} from "./dev/index.js";
import { DndContext, closestCenter } from '@dnd-kit/core';

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <DndContext collisionDetection={closestCenter}>
            {import.meta.env.DEV ? (
                <DevSupport ComponentPreviews={ComponentPreviews}
                            useInitialHook={useInitial}
                >
                    <App/>
                </DevSupport>
            ) : (
                <App/>
            )}
        </DndContext>
    </React.StrictMode>,
)
