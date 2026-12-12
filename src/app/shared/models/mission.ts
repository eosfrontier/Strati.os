export interface MissionShuttleAssignment {
    shuttle: string;
    pilot1?: string;
    pilot2?: string;
}

export class Mission {
    _id: string;
    priority: number;
    creationtimestamp: number; // epoch
    type: string;
    goal: string;
    colorcode: string;
    title: string;
    iccMissionCode?: string;
    authorised: boolean;
    authorisedby: string;
    xo?: string;
    icdate: string; // string? Yup. In-game date.
    shuttle: string;
    pilot1?: string;
    pilot2?: string;
    shuttles?: MissionShuttleAssignment[];
    status?: string;
    missionLogId?: string;
    aar?: string;
    departureTime?: Date;
    returnedTime?: Date;
    archivedTime?: Date;
    delayed: boolean;
    editcounter: number;
}
