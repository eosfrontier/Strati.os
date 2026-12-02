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
    status?: string;
    departureTime?: Date;
    returnedTime?: Date;
    delayed: boolean;
    editcounter: number;
}
